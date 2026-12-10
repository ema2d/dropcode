package com.dropcode.backend.share;

import java.time.Duration;
import java.util.Arrays;

/** Lifetimes the uploader can pick. The API uses the short labels ("15m", "1h", "3h", "24h", "7d"). */
enum ShareExpiry {
    FIFTEEN_MINUTES("15m", Duration.ofMinutes(15)),
    ONE_HOUR("1h", Duration.ofHours(1)),
    THREE_HOURS("3h", Duration.ofHours(3)),
    ONE_DAY("24h", Duration.ofHours(24)),
    SEVEN_DAYS("7d", Duration.ofDays(7));

    /** Short by default: a file shared from one device to another is usually picked up within minutes. */
    static final ShareExpiry DEFAULT = FIFTEEN_MINUTES;

    private final String label;
    private final Duration duration;

    ShareExpiry(String label, Duration duration) {
        this.label = label;
        this.duration = duration;
    }

    String label() {
        return label;
    }

    Duration duration() {
        return duration;
    }

    static ShareExpiry fromLabel(String label) {
        if (label == null) {
            return DEFAULT;
        }
        return Arrays.stream(values())
                .filter(e -> e.label.equals(label))
                .findFirst()
                .orElseThrow(() -> ShareErrors.badRequest("expiry must be one of 15m, 1h, 3h, 24h, 7d"));
    }
}
