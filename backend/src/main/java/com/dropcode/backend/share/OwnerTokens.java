package com.dropcode.backend.share;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * The uploader's owner token: 32 random bytes, given once to the uploading device.
 * Only a SHA-256 hash is stored. A slow hash (Argon2) is not needed here: the token is random
 * and long, so nobody can guess it, unlike a password chosen by a person.
 */
final class OwnerTokens {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder URL_SAFE = Base64.getUrlEncoder().withoutPadding();

    private OwnerTokens() {
    }

    static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return URL_SAFE.encodeToString(bytes);
    }

    static String hash(String token) {
        return URL_SAFE.encodeToString(sha256(token));
    }

    /** Constant-time comparison, so response timing reveals nothing about the stored hash. */
    static boolean matches(String token, String storedHash) {
        if (token == null || token.isBlank() || token.length() > 128 || storedHash == null) {
            return false;
        }
        return MessageDigest.isEqual(hash(token).getBytes(StandardCharsets.US_ASCII), storedHash.getBytes(StandardCharsets.US_ASCII));
    }

    private static byte[] sha256(String token) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is always available", e);
        }
    }
}
