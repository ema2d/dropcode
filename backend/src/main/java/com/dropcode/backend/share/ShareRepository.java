package com.dropcode.backend.share;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;

import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Repository;

/**
 * Redis storage for share metadata.
 * <ul>
 *   <li>{@code share:{code}} — Hash with the share fields, TTL = share lifetime</li>
 *   <li>{@code expiry:index} — Sorted set of objectKeys scored by expiresAt (epoch ms),
 *       so the cleanup job can delete R2 objects after the Redis key has expired</li>
 * </ul>
 * Multi-step writes use Lua scripts so they are atomic.
 */
@Repository
class ShareRepository {

    static final String EXPIRY_INDEX = "expiry:index";
    static final String MULTIPART_PREFIX = "mpu:";

    private static final RedisScript<Long> CREATE =
            RedisScript.of(new ClassPathResource("scripts/share-create.lua"), Long.class);
    private static final RedisScript<Long> MARK_READY =
            RedisScript.of(new ClassPathResource("scripts/share-mark-ready.lua"), Long.class);
    private static final RedisScript<Long> REMOVE_IF_DUE =
            RedisScript.of(new ClassPathResource("scripts/expiry-index-remove.lua"), Long.class);
    private static final RedisScript<String> DELETE_NOW =
            RedisScript.of(new ClassPathResource("scripts/share-delete-now.lua"), String.class);
    private static final RedisScript<Long> RECORD_FAILURE =
            RedisScript.of(new ClassPathResource("scripts/share-record-failure.lua"), Long.class);
    private static final RedisScript<Long> CONSUME_DOWNLOAD =
            RedisScript.of(new ClassPathResource("scripts/share-consume-download.lua"), Long.class);

    private final StringRedisTemplate redis;

    ShareRepository(StringRedisTemplate redis) {
        this.redis = redis;
    }

    static String key(String code) {
        return "share:" + code;
    }

    /**
     * Stores a new share if its code is not taken.
     *
     * @return {@code false} on code collision — the caller should generate a new code and retry
     */
    boolean createIfAbsent(Share share, Duration ttl) {
        return createIfAbsent(share, ttl, null);
    }

    /**
     * Same, and keeps the hash of the uploader's owner token next to the share
     * (field {@code ownerHash}), so only the uploader can see its status or delete it early.
     */
    boolean createIfAbsent(Share share, Duration ttl, String ownerHash) {
        List<String> args = new ArrayList<>();
        args.add(String.valueOf(ttl.toMillis()));
        args.add(share.objectKey());
        args.add(String.valueOf(share.expiresAt().toEpochMilli()));
        toHash(share).forEach((field, value) -> {
            args.add(field);
            args.add(value);
        });
        if (ownerHash != null) {
            args.add("ownerHash");
            args.add(ownerHash);
        }

        Long created = redis.execute(CREATE, List.of(key(share.code()), EXPIRY_INDEX), args.toArray());
        return created != null && created == 1L;
    }

    Optional<Share> find(String code) {
        Map<Object, Object> hash = redis.opsForHash().entries(key(code));
        return hash.isEmpty() ? Optional.empty() : Optional.of(fromHash(code, hash));
    }

    /**
     * Marks an uploaded share as READY with its final expiry.
     *
     * @return {@code false} if the share does not exist or is not PENDING
     */
    boolean markReady(String code, Instant expiresAt) {
        Long updated = redis.execute(MARK_READY, List.of(key(code), EXPIRY_INDEX),
                String.valueOf(expiresAt.toEpochMilli()));
        return updated != null && updated == 1L;
    }

    /**
     * Atomically uses up one download. Safe under concurrency: with {@code remaining = N},
     * exactly N callers succeed no matter how many arrive at once.
     * When the last download is consumed the share key is deleted immediately and the
     * R2 object is re-scheduled in {@code expiry:index} for deletion at {@code objectDeleteAt}.
     *
     * @return downloads left after this one, or empty if the share is missing, not READY, or used up
     */
    OptionalInt consumeDownload(String code, Instant objectDeleteAt) {
        Long left = redis.execute(CONSUME_DOWNLOAD, List.of(key(code), EXPIRY_INDEX),
                String.valueOf(objectDeleteAt.toEpochMilli()));
        return left == null || left < 0 ? OptionalInt.empty() : OptionalInt.of(left.intValue());
    }

    /** R2 objects whose share has expired or was used up (score <= now), oldest first. */
    List<String> findDueObjectKeys(Instant now, int limit) {
        var keys = redis.opsForZSet().rangeByScore(EXPIRY_INDEX, Double.NEGATIVE_INFINITY,
                now.toEpochMilli(), 0, limit);
        return keys == null ? List.of() : List.copyOf(keys);
    }

    /** Removes the entry only if it is still due (its score was not moved into the future meanwhile). */
    boolean removeFromExpiryIndexIfDue(String objectKey, Instant now) {
        Long removed = redis.execute(REMOVE_IF_DUE, List.of(EXPIRY_INDEX), objectKey,
                String.valueOf(now.toEpochMilli()));
        return removed != null && removed == 1L;
    }

    /**
     * Counts one wrong password on this file (from any IP). Never creates the key, so an
     * expired or used-up share is not brought back without a TTL.
     *
     * @return wrong attempts so far, or 0 if the share no longer exists
     */
    long recordFailedAttempt(String code) {
        Long count = redis.execute(RECORD_FAILURE, List.of(key(code)));
        return count == null ? 0 : count;
    }

    /** The stored hash of the owner token, if the share exists and has one. */
    Optional<String> ownerHash(String code) {
        Object hash = redis.opsForHash().get(key(code), "ownerHash");
        return Optional.ofNullable((String) hash);
    }

    /**
     * Deletes the share now and makes its R2 object due for cleanup now.
     *
     * @return the R2 object key to delete, or empty if the share was already gone
     */
    /**
     * Remembers the R2 multipart upload behind an object (key {@code mpu:{objectKey}}), so the cleanup
     * job can abort it if the upload is never finished. Outlives the pending share on purpose.
     */
    void rememberMultipart(String objectKey, String uploadId, Duration ttl) {
        redis.opsForValue().set(MULTIPART_PREFIX + objectKey, uploadId, ttl);
    }

    Optional<String> multipartUploadId(String objectKey) {
        return Optional.ofNullable(redis.opsForValue().get(MULTIPART_PREFIX + objectKey));
    }

    void forgetMultipart(String objectKey) {
        redis.delete(MULTIPART_PREFIX + objectKey);
    }

    Optional<String> deleteNow(String code, Instant now) {
        String objectKey = redis.execute(DELETE_NOW, List.of(key(code), EXPIRY_INDEX), String.valueOf(now.toEpochMilli()));
        return Optional.ofNullable(objectKey);
    }

    void delete(String code) {
        redis.delete(key(code));
    }

    private static Map<String, String> toHash(Share s) {
        Map<String, String> hash = new LinkedHashMap<>();
        hash.put("objectKey", s.objectKey());
        hash.put("size", String.valueOf(s.size()));
        hash.put("status", s.status().name());
        hash.put("remaining", String.valueOf(s.remaining()));
        hash.put("protected", String.valueOf(s.passwordProtected()));
        putIfNotNull(hash, "authHash", s.authHash());
        putIfNotNull(hash, "salt", s.salt());
        putIfNotNull(hash, "encMeta", s.encMeta());
        putIfNotNull(hash, "fileKey", s.fileKey());
        hash.put("failedAttempts", String.valueOf(s.failedAttempts()));
        hash.put("lifetime", String.valueOf(s.lifetime().toSeconds()));
        hash.put("expiresAt", String.valueOf(s.expiresAt().toEpochMilli()));
        return hash;
    }

    private static void putIfNotNull(Map<String, String> hash, String field, String value) {
        if (value != null) {
            hash.put(field, value);
        }
    }

    private static Share fromHash(String code, Map<Object, Object> h) {
        return new Share(
                code,
                (String) h.get("objectKey"),
                Long.parseLong((String) h.get("size")),
                ShareStatus.valueOf((String) h.get("status")),
                Integer.parseInt((String) h.get("remaining")),
                Boolean.parseBoolean((String) h.get("protected")),
                (String) h.get("authHash"),
                (String) h.get("salt"),
                (String) h.get("encMeta"),
                (String) h.get("fileKey"),
                Integer.parseInt((String) h.get("failedAttempts")),
                Duration.ofSeconds(Long.parseLong((String) h.get("lifetime"))),
                Instant.ofEpochMilli(Long.parseLong((String) h.get("expiresAt"))));
    }
}
