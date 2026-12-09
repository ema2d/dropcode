package com.dropcode.backend.report;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.data.domain.Range;
import org.springframework.data.redis.connection.Limit;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.connection.stream.RecordId;
import org.springframework.data.redis.connection.stream.StreamRecords;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Repository;

import com.dropcode.backend.report.ReportDtos.ReportReason;
import com.dropcode.backend.report.ReportDtos.ReportView;

/**
 * Reports live in the Redis stream {@code reports}: append-only, ordered by time, and the
 * entry id already carries the time it was added. Capped so spam can never fill Redis.
 */
@Repository
class ReportRepository {

    static final String KEY = "reports";
    static final int MAX_REPORTS = 1000;

    private final StringRedisTemplate redis;

    ReportRepository(StringRedisTemplate redis) {
        this.redis = redis;
    }

    String add(String code, ReportReason reason, String details, String contact) {
        Map<String, String> fields = new LinkedHashMap<>();
        fields.put("code", code);
        fields.put("reason", reason.name());
        fields.put("details", details == null ? "" : details);
        fields.put("contact", contact == null ? "" : contact);
        RecordId id = redis.opsForStream().add(StreamRecords.newRecord().in(KEY).ofMap(fields));
        redis.opsForStream().trim(KEY, MAX_REPORTS, true);
        return id == null ? "" : id.getValue();
    }

    /** Newest first. */
    List<ReportView> latest(int count) {
        List<MapRecord<String, Object, Object>> records =
                redis.opsForStream().reverseRange(KEY, Range.unbounded(), Limit.limit().count(count));
        if (records == null) {
            return List.of();
        }
        return records.stream().map(ReportRepository::toView).toList();
    }

    boolean delete(String id) {
        Long removed = redis.opsForStream().delete(KEY, RecordId.of(id));
        return removed != null && removed > 0;
    }

    private static ReportView toView(MapRecord<String, Object, Object> record) {
        Map<Object, Object> f = record.getValue();
        return new ReportView(
                record.getId().getValue(),
                String.valueOf(f.get("code")),
                ReportReason.valueOf(String.valueOf(f.get("reason"))),
                emptyToNull(f.get("details")),
                emptyToNull(f.get("contact")),
                Instant.ofEpochMilli(record.getId().getTimestamp()));
    }

    private static String emptyToNull(Object value) {
        return value == null || value.toString().isEmpty() ? null : value.toString();
    }
}
