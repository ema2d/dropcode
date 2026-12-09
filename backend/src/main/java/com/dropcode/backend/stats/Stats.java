package com.dropcode.backend.stats;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

/**
 * Daily totals for the admin dashboard: one Redis hash per day ({@code stats:day:2026-12-03}), one
 * number per metric. Nothing about who did what: no codes, no IPs, no file names.
 * Counting never fails the request it counts.
 */
@Component
public class Stats {

    public enum Metric {
        UPLOADS, UPLOADED_BYTES, PROTECTED_UPLOADS, DOWNLOADS, OWNER_DELETES, ADMIN_DELETES, REPORTS,
        RATE_LIMITED, CAPTCHAS,
        /** A device opened Dropcode as an installed app for the first time. */
        INSTALLS
    }

    private static final Logger log = LoggerFactory.getLogger(Stats.class);
    static final String PREFIX = "stats:day:";
    /** A bit over a year, so "same day last year" stays possible. */
    static final Duration KEEP = Duration.ofDays(400);

    private final StringRedisTemplate redis;
    private final Clock clock;
    private final ZoneId zone;

    Stats(StringRedisTemplate redis, Clock clock, @Value("${dropcode.stats.zone:Asia/Riyadh}") ZoneId zone) {
        this.redis = redis;
        this.clock = clock;
        this.zone = zone;
    }

    public void count(Metric metric) {
        add(metric, 1);
    }

    public void add(Metric metric, long amount) {
        String key = PREFIX + today();
        try {
            redis.opsForHash().increment(key, metric.name(), amount);
            redis.expire(key, KEEP);
        } catch (RuntimeException e) {
            log.warn("Could not count {}: {}", metric, e.getMessage());
        }
    }

    /** The last {@code days} days, oldest first, today included. Days without activity are zeros. */
    public List<DayStats> lastDays(int days) {
        LocalDate today = today();
        List<DayStats> result = new ArrayList<>(days);
        for (int i = days - 1; i >= 0; i--) {
            LocalDate date = today.minusDays(i);
            Map<Object, Object> values = redis.opsForHash().entries(PREFIX + date);
            result.add(DayStats.of(date, values));
        }
        return result;
    }

    /** Shares that exist right now (waiting for upload or ready to download). */
    public long activeShares() {
        long count = 0;
        try (Cursor<String> keys = redis.scan(ScanOptions.scanOptions().match("share:*").count(500).build())) {
            while (keys.hasNext()) {
                keys.next();
                count++;
            }
        }
        return count;
    }

    LocalDate today() {
        return LocalDate.now(clock.withZone(zone));
    }

    public record DayStats(LocalDate date, long uploads, long uploadedBytes, long protectedUploads, long downloads,
            long ownerDeletes, long adminDeletes, long reports, long rateLimited, long captchas, long installs) {

        static DayStats of(LocalDate date, Map<Object, Object> values) {
            return new DayStats(date,
                    get(values, Metric.UPLOADS), get(values, Metric.UPLOADED_BYTES),
                    get(values, Metric.PROTECTED_UPLOADS), get(values, Metric.DOWNLOADS),
                    get(values, Metric.OWNER_DELETES), get(values, Metric.ADMIN_DELETES),
                    get(values, Metric.REPORTS), get(values, Metric.RATE_LIMITED), get(values, Metric.CAPTCHAS),
                    get(values, Metric.INSTALLS));
        }

        private static long get(Map<Object, Object> values, Metric metric) {
            Object value = values.get(metric.name());
            return value == null ? 0 : Long.parseLong(value.toString());
        }
    }
}
