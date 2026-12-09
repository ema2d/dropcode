package com.dropcode.backend.audit;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.function.Predicate;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.domain.Range;
import org.springframework.data.redis.connection.Limit;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.connection.stream.StreamRecords;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import com.dropcode.backend.security.ClientIpResolver;

import jakarta.servlet.http.HttpServletRequest;

/**
 * The file log for the admin: one entry per event (upload, download, wrong password, delete, report),
 * with when, which share, and who (IP, country, browser and device). Never the file or its name.
 * Kept in the Redis stream {@code audit:events}; entries are kept for {@code dropcode.audit.retention-days}
 * (0 = forever, the owner's choice). Logging never fails the request it describes.
 */
@Component
public class AuditLog {

    static final String KEY = "audit:events";
    /** How far back a search looks, so one search can never read an endless log. */
    static final int MAX_SCANNED = 100_000;

    private static final Logger log = LoggerFactory.getLogger(AuditLog.class);
    private static final RedisScript<Long> TRIM_OLDER_THAN =
            RedisScript.of(new ClassPathResource("scripts/audit-trim.lua"), Long.class);

    private final StringRedisTemplate redis;
    private final ClientIpResolver ips;
    private final Clock clock;
    private final int retentionDays;

    AuditLog(StringRedisTemplate redis, ClientIpResolver ips, Clock clock,
            @Value("${dropcode.audit.retention-days:0}") int retentionDays) {
        this.redis = redis;
        this.ips = ips;
        this.clock = clock;
        this.retentionDays = retentionDays;
    }

    /** Facts about the share; null values are left out. */
    public record Details(String shareId, String code, Long size, Boolean passwordProtected, String expiry,
            Integer downloads, Integer remaining) {

        public static Details of(String objectKey, String code) {
            return new Details(shareId(objectKey), code, null, null, null, null, null);
        }

        static String shareId(String objectKey) {
            return objectKey == null ? null : objectKey.replaceFirst("^objects/", "");
        }
    }

    /** Records an event for the current HTTP request's client (or none, for background jobs). */
    public void record(AuditEvent type, Details details) {
        try {
            Map<String, String> fields = new LinkedHashMap<>();
            fields.put("type", type.name());
            put(fields, "shareId", details.shareId());
            put(fields, "code", details.code());
            put(fields, "size", details.size());
            put(fields, "protected", details.passwordProtected());
            put(fields, "expiry", details.expiry());
            put(fields, "downloads", details.downloads());
            put(fields, "remaining", details.remaining());
            HttpServletRequest request = currentRequest();
            if (request != null) {
                put(fields, "ip", ips.resolve(request));
                put(fields, "country", ips.country(request));
                String ua = request.getHeader("User-Agent");
                put(fields, "device", UserAgents.describe(ua));
                put(fields, "userAgent", ua == null ? null : ua.substring(0, Math.min(ua.length(), 300)));
            }
            redis.opsForStream().add(StreamRecords.newRecord().in(KEY).ofMap(fields));
        } catch (RuntimeException e) {
            log.warn("Could not write the file log entry {}: {}", type, e.getMessage());
        }
    }

    /** Newest first; {@code query} matches a code, an IP or a share id exactly (empty = everything). */
    public List<Entry> search(String query, int limit) {
        String q = query == null ? "" : query.strip();
        Predicate<Entry> matches = q.isEmpty() ? e -> true
                : e -> q.equalsIgnoreCase(e.code()) || q.equals(e.ip()) || q.equals(e.shareId());
        List<Entry> found = new ArrayList<>();
        scanNewestFirst(entry -> {
            if (matches.test(entry)) {
                found.add(entry);
            }
            return found.size() < limit;
        });
        return found;
    }

    /** Every entry, newest first, for the CSV export. */
    public void forEach(Consumer<Entry> consumer) {
        scanNewestFirst(entry -> {
            consumer.accept(entry);
            return true;
        });
    }

    private void scanNewestFirst(Predicate<Entry> keepGoing) {
        String upper = "+";
        int scanned = 0;
        while (scanned < MAX_SCANNED) {
            Range<String> range = upper.equals("+") ? Range.unbounded() : Range.leftUnbounded(Range.Bound.exclusive(upper));
            List<MapRecord<String, Object, Object>> batch =
                    redis.opsForStream().reverseRange(KEY, range, Limit.limit().count(500));
            if (batch == null || batch.isEmpty()) {
                return;
            }
            for (MapRecord<String, Object, Object> record : batch) {
                scanned++;
                if (!keepGoing.test(Entry.of(record))) {
                    return;
                }
            }
            upper = batch.get(batch.size() - 1).getId().getValue();
        }
    }

    /** Daily: drop entries older than the retention period, if one is set. */
    @Scheduled(cron = "${dropcode.audit.trim-cron:0 30 3 * * *}")
    void trim() {
        if (retentionDays <= 0) {
            return;
        }
        Instant cutoff = clock.instant().minus(Duration.ofDays(retentionDays));
        Long removed = redis.execute(TRIM_OLDER_THAN, List.of(KEY), cutoff.toEpochMilli() + "-0");
        if (removed != null && removed > 0) {
            log.info("Removed {} file log entries older than {} days", removed, retentionDays);
        }
    }

    public record Entry(String id, Instant at, String type, String shareId, String code, String ip, String country,
            String device, String userAgent, Long size, Boolean passwordProtected, String expiry, Integer downloads,
            Integer remaining) {

        static Entry of(MapRecord<String, Object, Object> record) {
            Map<Object, Object> f = record.getValue();
            return new Entry(record.getId().getValue(), Instant.ofEpochMilli(record.getId().getTimestamp()),
                    str(f, "type"), str(f, "shareId"), str(f, "code"), str(f, "ip"), str(f, "country"),
                    str(f, "device"), str(f, "userAgent"),
                    f.containsKey("size") ? Long.valueOf(str(f, "size")) : null,
                    f.containsKey("protected") ? Boolean.valueOf(str(f, "protected")) : null,
                    str(f, "expiry"),
                    f.containsKey("downloads") ? Integer.valueOf(str(f, "downloads")) : null,
                    f.containsKey("remaining") ? Integer.valueOf(str(f, "remaining")) : null);
        }

        private static String str(Map<Object, Object> f, String key) {
            Object v = f.get(key);
            return v == null ? null : v.toString();
        }
    }

    private static void put(Map<String, String> fields, String key, Object value) {
        if (value != null) {
            fields.put(key, value.toString());
        }
    }

    private static HttpServletRequest currentRequest() {
        return RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes
                ? attributes.getRequest() : null;
    }
}
