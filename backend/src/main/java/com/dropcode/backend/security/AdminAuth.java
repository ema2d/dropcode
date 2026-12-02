package com.dropcode.backend.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.ErrorResponseException;

import com.dropcode.backend.common.Problems;

/**
 * The admin endpoints ({@code /api/v1/admin/**}) need header {@code X-Admin-Token} equal to
 * {@code ADMIN_TOKEN}. Without that variable they are switched off. A missing or wrong token
 * gets a plain 404, so nobody learns that admin endpoints exist.
 */
@Component
public class AdminAuth {

    public static final String HEADER = "X-Admin-Token";
    /** Long enough that guessing is hopeless even without the rate limit. */
    public static final int MIN_TOKEN_LENGTH = 32;

    private final byte[] expectedDigest;
    private final AbuseGuard guard;

    AdminAuth(@Value("${dropcode.admin.token:}") String token, AbuseGuard guard) {
        this.expectedDigest = token == null || token.isBlank() ? null : sha256(token);
        this.guard = guard;
    }

    public boolean enabled() {
        return expectedDigest != null;
    }

    /**
     * Only wrong tokens count towards the limit: using the dashboard normally is never blocked,
     * guessing the token is.
     */
    public void require(String presented, String ip) {
        guard.checkAdminFailures(ip);
        if (!matches(presented)) {
            guard.recordAdminFailure(ip);
            throw notFound();
        }
    }

    boolean matches(String presented) {
        // Compare digests in constant time: the time taken reveals nothing about the token
        return enabled() && presented != null && presented.length() <= 512
                && MessageDigest.isEqual(expectedDigest, sha256(presented));
    }

    private static ErrorResponseException notFound() {
        return Problems.of(HttpStatus.NOT_FOUND, "NOT_FOUND", "Not found", "Nothing here.");
    }

    private static byte[] sha256(String value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is always available", e);
        }
    }
}
