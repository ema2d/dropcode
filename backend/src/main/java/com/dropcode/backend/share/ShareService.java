package com.dropcode.backend.share;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.UUID;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.dropcode.backend.audit.AuditEvent;
import com.dropcode.backend.audit.AuditLog;
import com.dropcode.backend.audit.AuditLog.Details;
import com.dropcode.backend.security.AbuseProperties;
import com.dropcode.backend.security.HumanCheck;
import com.dropcode.backend.stats.Stats;
import com.dropcode.backend.stats.Stats.Metric;
import com.dropcode.backend.share.ShareDtos.CompleteShareResponse;
import com.dropcode.backend.share.ShareDtos.CreateShareRequest;
import com.dropcode.backend.share.ShareDtos.CreateShareResponse;
import com.dropcode.backend.share.ShareDtos.DownloadRequest;
import com.dropcode.backend.share.ShareDtos.DownloadResponse;
import com.dropcode.backend.share.ShareDtos.OwnerStatusResponse;
import com.dropcode.backend.share.ShareDtos.ShareInfoResponse;
import com.dropcode.backend.share.ShareDtos.UploadPart;
import com.dropcode.backend.share.ShareDtos.UploadTarget;
import com.dropcode.backend.storage.PresignedUpload;
import com.dropcode.backend.storage.StorageService;

/**
 * Share lifecycle: create (PENDING + presigned PUT) → complete (verify upload, READY)
 * → info → download (atomic decrement + presigned GET). File bytes never pass through here.
 */
@Service
class ShareService {

    private static final Logger log = LoggerFactory.getLogger(ShareService.class);

    /** The uploader picks any number of downloads in this range (a counter in the UI). */
    static final int MIN_DOWNLOADS = 1;
    static final int MAX_DOWNLOADS = 30;
    static final Duration PENDING_TTL = Duration.ofMinutes(15);
    static final Duration UPLOAD_URL_TTL = Duration.ofMinutes(10);
    static final Duration DOWNLOAD_URL_TTL = Duration.ofSeconds(60);
    /**
     * After the last download the code stops working at once, but the R2 object stays long enough for the
     * download just handed out to finish, even a big file on a slow phone: one minute per 2 MB (a ~270 kbit/s
     * connection), at least 2 minutes, at most 4 hours (a 500 MB file). Keeping it longer costs no privacy: the share record,
     * and with it the key of a file without a password, is already gone, so only unreadable ciphertext remains.
     */
    static final Duration MIN_DELETE_GRACE = Duration.ofMinutes(2);
    static final Duration MAX_DELETE_GRACE = Duration.ofHours(4);
    static final long GRACE_BYTES_PER_MINUTE = 2L * 1024 * 1024;

    static Duration deleteGrace(long size) {
        long minutes = (Math.max(size, 0) + GRACE_BYTES_PER_MINUTE - 1) / GRACE_BYTES_PER_MINUTE;
        Duration grace = Duration.ofMinutes(minutes);
        if (grace.compareTo(MIN_DELETE_GRACE) < 0) return MIN_DELETE_GRACE;
        return grace.compareTo(MAX_DELETE_GRACE) > 0 ? MAX_DELETE_GRACE : grace;
    }
    static final int MAX_CODE_ATTEMPTS = 5;

    /**
     * The longest a file of this size may be kept (Emad's tiers, 2026-12): up to 50 MB any option (7 days),
     * up to 150 MB one day, above that 3 hours. Big files are for moving, not for storing.
     */
    static Duration maxLifetime(long size) {
        if (size > ShareDtos.VERY_LARGE_FILE_SIZE) return Duration.ofHours(3);
        if (size > ShareDtos.LARGE_FILE_SIZE) return Duration.ofHours(24);
        return Duration.ofDays(7);
    }
    /** Above this (16 MB) the file is uploaded in parts, so the browser never holds it whole. */
    static final long MULTIPART_THRESHOLD = 16L * 1024 * 1024;
    /** Every part but the last has exactly this size (R2 needs equal parts of at least 5 MB). */
    static final long PART_SIZE = 8L * 1024 * 1024;
    /**
     * How long the part URLs of a large upload stay valid: 2 hours, and 4 hours above 100 MB, so even a
     * 500 MB upload on a very slow connection finishes. The code stays reserved 30 minutes longer.
     */
    static Duration uploadWindow(long size) {
        return size > 100L * 1024 * 1024 ? Duration.ofHours(4) : Duration.ofHours(2);
    }

    static Duration multipartPendingTtl(long size) {
        return uploadWindow(size).plusMinutes(30);
    }
    /** How long the cleanup job remembers an unfinished multipart upload so it can abort it. */
    static final Duration MULTIPART_RECORD_TTL = Duration.ofDays(2);

    private final ShareRepository repository;
    private final StorageService storage;
    private final CodeGenerator codes;
    private final PasswordEncoder authTokenEncoder;
    private final Clock clock;
    private final AbuseProperties abuse;
    private final Stats stats;
    private final AuditLog audit;

    ShareService(ShareRepository repository, StorageService storage, CodeGenerator codes,
            PasswordEncoder authTokenEncoder, Clock clock, AbuseProperties abuse, Stats stats,
            AuditLog audit) {
        this.repository = repository;
        this.storage = storage;
        this.codes = codes;
        this.authTokenEncoder = authTokenEncoder;
        this.clock = clock;
        this.abuse = abuse;
        this.stats = stats;
        this.audit = audit;
    }

    CreateShareResponse create(CreateShareRequest request) {
        int downloads = request.downloads() == null ? 1 : request.downloads();
        if (downloads < MIN_DOWNLOADS || downloads > MAX_DOWNLOADS) {
            throw ShareErrors.badRequest("downloads must be between " + MIN_DOWNLOADS + " and " + MAX_DOWNLOADS);
        }
        ShareExpiry expiry = ShareExpiry.fromLabel(request.expiry());
        if (expiry.duration().compareTo(maxLifetime(request.size())) > 0) {
            throw ShareErrors.badRequest("Files over 150 MB can be kept for at most 3 hours, files over 50 MB for at most 24 hours.");
        }
        String authHash = validateKeys(request);

        boolean multipart = request.size() > MULTIPART_THRESHOLD;
        Duration pendingTtl = multipart ? multipartPendingTtl(request.size()) : PENDING_TTL;
        String objectKey = "objects/" + UUID.randomUUID();
        String ownerToken = OwnerTokens.newToken();
        Instant uploadDeadline = now().plus(pendingTtl);

        for (int attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
            String code = codes.generate();
            Share share = new Share(code, objectKey, request.size(), ShareStatus.PENDING, downloads,
                    request.passwordProtected(), authHash, request.salt(), request.encMeta(),
                    request.fileKey(), 0, expiry.duration(), uploadDeadline);

            if (repository.createIfAbsent(share, pendingTtl, OwnerTokens.hash(ownerToken))) {
                UploadTarget target = multipart ? multipartTarget(objectKey, request.size()) : singleTarget(objectKey, request.size());
                audit.record(AuditEvent.CREATED, new Details(Details.of(objectKey, code).shareId(), code, request.size(),
                        request.passwordProtected(), expiry.label(), downloads, null));
                return new CreateShareResponse(code, target, ownerToken);
            }
        }
        // ~28.6M codes: five collisions in a row means the code space is nearly full
        throw ShareErrors.unavailable("Could not allocate a share code. Please try again.");
    }

    private UploadTarget singleTarget(String objectKey, long size) {
        PresignedUpload upload = storage.presignUpload(objectKey, size, UPLOAD_URL_TTL);
        return new UploadTarget(upload.url(), upload.headers(), now().plus(UPLOAD_URL_TTL), null, null);
    }

    private UploadTarget multipartTarget(String objectKey, long size) {
        String uploadId = storage.startMultipartUpload(objectKey);
        repository.rememberMultipart(objectKey, uploadId, MULTIPART_RECORD_TTL);
        int count = partCount(size);
        List<UploadPart> parts = new ArrayList<>(count);
        for (int number = 1; number <= count; number++) {
            long partBytes = number < count ? PART_SIZE : size - PART_SIZE * (count - 1);
            PresignedUpload part = storage.presignUploadPart(objectKey, uploadId, number, partBytes, uploadWindow(size));
            parts.add(new UploadPart(number, part.url(), part.headers()));
        }
        return new UploadTarget(null, Map.of(), now().plus(uploadWindow(size)), PART_SIZE, parts);
    }

    static int partCount(long size) {
        return (int) ((size + PART_SIZE - 1) / PART_SIZE);
    }

    CompleteShareResponse complete(String rawCode) {
        String code = parse(rawCode);
        Share share = repository.find(code).orElseThrow(ShareErrors::notFound);

        if (share.status() == ShareStatus.READY) {
            // Idempotent: the uploader may retry after a network error
            return new CompleteShareResponse(code, share.expiresAt(), share.remaining());
        }

        Optional<String> uploadId = repository.multipartUploadId(share.objectKey());
        if (uploadId.isPresent()) {
            // R2 lists the parts it received; all of them must be there before they are joined
            if (!storage.completeMultipartUpload(share.objectKey(), uploadId.get(), partCount(share.size()))) {
                throw ShareErrors.conflict("The file has not been uploaded yet.");
            }
            repository.forgetMultipart(share.objectKey());
        }

        long uploaded = storage.objectSize(share.objectKey())
                .orElseThrow(() -> ShareErrors.conflict("The file has not been uploaded yet."));
        if (uploaded != share.size()) {
            storage.delete(share.objectKey());
            repository.delete(code);
            throw ShareErrors.badRequest("Uploaded file size does not match the declared size.");
        }

        Instant expiresAt = now().plus(share.lifetime());
        if (!repository.markReady(code, expiresAt)) {
            throw ShareErrors.notFound();
        }
        stats.count(Metric.UPLOADS);
        audit.record(AuditEvent.UPLOADED, details(share, null));
        stats.add(Metric.UPLOADED_BYTES, share.size());
        if (share.passwordProtected()) {
            stats.count(Metric.PROTECTED_UPLOADS);
        }
        return new CompleteShareResponse(code, expiresAt, share.remaining());
    }

    ShareInfoResponse info(String rawCode) {
        Share share = findReady(rawCode);
        boolean open = !share.passwordProtected();
        return new ShareInfoResponse(share.passwordProtected(), share.size(), share.expiresAt(), share.salt(),
                open ? share.encMeta() : null, open ? share.fileKey() : null);
    }

    /**
     * @param human the request's Turnstile proof, needed only once this file has had
     *              {@code shareFailuresBeforeCaptcha} wrong passwords (from any IPs)
     */
    DownloadResponse download(String rawCode, DownloadRequest request, HumanCheck human) {
        Share share = findReady(rawCode);

        if (share.passwordProtected()) {
            // Guessing spread over many IPs: the file is never locked, but bots stop here
            if (share.failedAttempts() >= abuse.shareFailuresBeforeCaptcha() && !human.passed()) {
                stats.count(Metric.CAPTCHAS);
                throw ShareErrors.captchaRequired();
            }
            String token = request == null ? null : request.authToken();
            if (token == null || !authTokenEncoder.matches(token, share.authHash())) {
                repository.recordFailedAttempt(share.code());
                audit.record(AuditEvent.WRONG_PASSWORD, details(share, null));
                throw ShareErrors.unauthorized();
            }
        }

        OptionalInt left = repository.consumeDownload(share.code(), now().plus(deleteGrace(share.size())));
        if (left.isEmpty()) {
            // Someone else took the last download between find() and here
            throw ShareErrors.notFound();
        }

        URI url = storage.presignDownload(share.objectKey(), DOWNLOAD_URL_TTL);
        stats.count(Metric.DOWNLOADS);
        audit.record(AuditEvent.DOWNLOADED, details(share, left.getAsInt()));
        return new DownloadResponse(url, share.encMeta(), share.fileKey(), left.getAsInt());
    }

    /** The uploader looks at their own share: status, expiry, downloads left. Wrong token = same 404. */
    OwnerStatusResponse ownerStatus(String rawCode, String ownerToken) {
        String code = parse(rawCode);
        requireOwner(code, ownerToken);
        Share share = repository.find(code).orElseThrow(ShareErrors::notFound);
        return new OwnerStatusResponse(share.status(), share.size(), share.expiresAt(), share.remaining(),
                share.passwordProtected());
    }

    /**
     * The uploader deletes their share before it expires: the code stops working at once and the
     * file is removed from R2 now (or by the cleanup job within minutes if R2 is unreachable).
     */
    void deleteNow(String rawCode, String ownerToken) {
        String code = parse(rawCode);
        requireOwner(code, ownerToken);
        deleteShareAndObject(code).ifPresent(objectKey -> {
            stats.count(Metric.OWNER_DELETES);
            audit.record(AuditEvent.OWNER_DELETED, Details.of(objectKey, code));
        });
    }

    /**
     * Admin removal after a report: no owner token needed (the caller passed AdminAuth).
     *
     * @return false if there was no such share (already expired or used up)
     */
    boolean adminDelete(String rawCode) {
        String code = parse(rawCode);
        Optional<String> deleted = deleteShareAndObject(code);
        deleted.ifPresent(objectKey -> {
            stats.count(Metric.ADMIN_DELETES);
            audit.record(AuditEvent.ADMIN_DELETED, Details.of(objectKey, code));
        });
        return deleted.isPresent();
    }

    /** @return the deleted share's object key, if there was a share */
    private Optional<String> deleteShareAndObject(String code) {
        Instant now = now();
        return repository.deleteNow(code, now).map(objectKey -> {
            try {
                storage.delete(objectKey);
                repository.removeFromExpiryIndexIfDue(objectKey, now);
            } catch (RuntimeException e) {
                log.warn("Could not delete {} right away; the cleanup job will retry", objectKey, e);
            }
            return objectKey;
        });
    }

    private static Details details(Share share, Integer remaining) {
        return new Details(Details.of(share.objectKey(), share.code()).shareId(), share.code(), share.size(),
                share.passwordProtected(), null, null, remaining);
    }

    private void requireOwner(String code, String ownerToken) {
        boolean owner = repository.ownerHash(code)
                .map(stored -> OwnerTokens.matches(ownerToken, stored))
                .orElse(false);
        if (!owner) {
            // Unknown code, expired share or wrong token: indistinguishable on purpose
            throw ShareErrors.notFound();
        }
    }

    /** @return Argon2id hash of the authToken for protected shares, else null */
    private String validateKeys(CreateShareRequest request) {
        if (request.passwordProtected()) {
            if (isBlank(request.authToken()) || isBlank(request.salt())) {
                throw ShareErrors.badRequest("Protected shares need authToken and salt.");
            }
            if (request.fileKey() != null) {
                // The key of a protected share must never reach the server
                throw ShareErrors.badRequest("Protected shares must not send fileKey.");
            }
            return authTokenEncoder.encode(request.authToken());
        }
        if (isBlank(request.fileKey())) {
            throw ShareErrors.badRequest("Unprotected shares need fileKey.");
        }
        if (request.authToken() != null || request.salt() != null) {
            throw ShareErrors.badRequest("Unprotected shares must not send authToken or salt.");
        }
        return null;
    }

    private Share findReady(String rawCode) {
        return repository.find(parse(rawCode))
                .filter(s -> s.status() == ShareStatus.READY)
                .orElseThrow(ShareErrors::notFound);
    }

    private String parse(String rawCode) {
        String code = codes.normalize(rawCode);
        if (!codes.isValid(code)) {
            throw ShareErrors.notFound();
        }
        return code;
    }

    /** Redis stores epoch millis, so keep Instants at millisecond precision. */
    private Instant now() {
        return clock.instant().truncatedTo(ChronoUnit.MILLIS);
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
