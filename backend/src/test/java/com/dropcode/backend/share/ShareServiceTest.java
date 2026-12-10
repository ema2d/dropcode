package com.dropcode.backend.share;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.ErrorResponseException;

import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

import com.dropcode.backend.security.AbuseProperties;
import com.dropcode.backend.security.HumanCheck;
import com.dropcode.backend.share.ShareDtos.CreateShareRequest;
import com.dropcode.backend.share.ShareDtos.DownloadRequest;
import com.dropcode.backend.storage.PresignedUpload;
import com.dropcode.backend.storage.StorageService;

/** Fast unit tests: everything around ShareService is mocked, time is frozen. */
class ShareServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-28T12:00:00Z");
    private static final HumanCheck NOT_HUMAN = () -> false;
    private static final HumanCheck HUMAN = () -> true;

    private final ShareRepository repository = mock(ShareRepository.class);
    private final StorageService storage = mock(StorageService.class);
    private final CodeGenerator codes = mock(CodeGenerator.class);
    private final PasswordEncoder encoder = mock(PasswordEncoder.class);
    private final com.dropcode.backend.audit.AuditLog audit = mock(com.dropcode.backend.audit.AuditLog.class);
    private ShareService service;

    @BeforeEach
    void setUp() {
        AbuseProperties abuse = new Binder(new MapConfigurationPropertySource(Map.of("dropcode.abuse.share-failures-before-captcha", "100")))
                .bindOrCreate("dropcode.abuse", AbuseProperties.class);
        service = new ShareService(repository, storage, codes, encoder, Clock.fixed(NOW, ZoneOffset.UTC), abuse,
                org.mockito.Mockito.mock(com.dropcode.backend.stats.Stats.class), audit);
        when(codes.generate()).thenReturn("AAAAA", "BBBBB", "CCCCC", "DDDDD", "EEEEE", "FFFFF");
        when(codes.normalize(any())).thenAnswer(i -> new CodeGenerator().normalize(i.getArgument(0)));
        when(codes.isValid(any())).thenAnswer(i -> new CodeGenerator().isValid(i.getArgument(0)));
        when(storage.presignUpload(any(), anyLong(), any()))
                .thenReturn(new PresignedUpload(URI.create("https://r2/put"), Map.of()));
        when(storage.presignDownload(any(), any())).thenReturn(URI.create("https://r2/get"));
        when(encoder.encode("token")).thenReturn("argon-hash");
    }

    // ---- create ----

    @Test
    void create_storesPendingShareWithDefaults() {
        when(repository.createIfAbsent(any(), any(), any())).thenReturn(true);

        var response = service.create(unprotected(1024, null, null));

        ArgumentCaptor<Share> saved = ArgumentCaptor.forClass(Share.class);
        verify(repository).createIfAbsent(saved.capture(), eq(ShareService.PENDING_TTL), any());
        Share share = saved.getValue();
        assertThat(response.code()).isEqualTo("AAAAA");
        assertThat(share.status()).isEqualTo(ShareStatus.PENDING);
        assertThat(share.remaining()).isEqualTo(1);
        assertThat(share.lifetime()).isEqualTo(Duration.ofMinutes(15));
        assertThat(share.expiresAt()).isEqualTo(NOW.plus(ShareService.PENDING_TTL));
        assertThat(share.objectKey()).startsWith("objects/").doesNotContain("AAAAA");
        verify(storage).presignUpload(share.objectKey(), 1024, ShareService.UPLOAD_URL_TTL);
    }

    @Test
    void create_retriesWithNewCodeOnCollision() {
        when(repository.createIfAbsent(any(), any(), any())).thenReturn(false, false, true);

        var response = service.create(unprotected(10, 3, "7d"));

        assertThat(response.code()).isEqualTo("CCCCC");
        verify(repository, times(3)).createIfAbsent(any(), any(), any());
    }

    @Test
    void create_givesUpAfterMaxAttempts() {
        when(repository.createIfAbsent(any(), any(), any())).thenReturn(false);

        assertStatus(() -> service.create(unprotected(10, null, null)), HttpStatus.SERVICE_UNAVAILABLE);
        verify(repository, times(ShareService.MAX_CODE_ATTEMPTS)).createIfAbsent(any(), any(), any());
        verify(storage, never()).presignUpload(any(), anyLong(), any());
    }

    @Test
    void create_rejectsInvalidOptions() {
        assertStatus(() -> service.create(unprotected(10, 0, null)), HttpStatus.BAD_REQUEST);
        assertStatus(() -> service.create(unprotected(10, 31, null)), HttpStatus.BAD_REQUEST);
        assertStatus(() -> service.create(unprotected(10, null, "2h")), HttpStatus.BAD_REQUEST);
    }

    @Test
    void create_protectedHashesTokenAndNeverStoresPlainToken() {
        when(repository.createIfAbsent(any(), any(), any())).thenReturn(true);

        service.create(new CreateShareRequest(10, null, null, true, "meta", "token", "salt", null));

        ArgumentCaptor<Share> saved = ArgumentCaptor.forClass(Share.class);
        verify(repository).createIfAbsent(saved.capture(), any(), any());
        assertThat(saved.getValue().authHash()).isEqualTo("argon-hash");
        assertThat(saved.getValue().fileKey()).isNull();
    }

    @Test
    void create_rejectsWrongKeyCombinations() {
        // protected without token / salt
        assertStatus(() -> service.create(new CreateShareRequest(10, null, null, true, "m", null, "salt", null)),
                HttpStatus.BAD_REQUEST);
        // protected but leaking fileKey
        assertStatus(() -> service.create(new CreateShareRequest(10, null, null, true, "m", "token", "salt", "key")),
                HttpStatus.BAD_REQUEST);
        // unprotected without fileKey
        assertStatus(() -> service.create(new CreateShareRequest(10, null, null, false, "m", null, null, null)),
                HttpStatus.BAD_REQUEST);
        verify(repository, never()).createIfAbsent(any(), any(), any());
    }

    // ---- complete ----

    @Test
    void complete_marksReadyWithChosenLifetime() {
        when(repository.find("AAAAA")).thenReturn(Optional.of(share(ShareStatus.PENDING, false)));
        when(storage.objectSize("objects/x")).thenReturn(Optional.of(100L));
        when(repository.markReady(any(), any())).thenReturn(true);

        var response = service.complete(" aaaaa ");

        assertThat(response.expiresAt()).isEqualTo(NOW.plus(Duration.ofHours(1)));
        verify(repository).markReady("AAAAA", NOW.plus(Duration.ofHours(1)));
    }

    @Test
    void complete_beforeUpload_isConflict() {
        when(repository.find("AAAAA")).thenReturn(Optional.of(share(ShareStatus.PENDING, false)));
        when(storage.objectSize("objects/x")).thenReturn(Optional.empty());

        assertStatus(() -> service.complete("AAAAA"), HttpStatus.CONFLICT);
        verify(repository, never()).markReady(any(), any());
    }

    @Test
    void complete_sizeMismatch_deletesEverything() {
        when(repository.find("AAAAA")).thenReturn(Optional.of(share(ShareStatus.PENDING, false)));
        when(storage.objectSize("objects/x")).thenReturn(Optional.of(999L));

        assertStatus(() -> service.complete("AAAAA"), HttpStatus.BAD_REQUEST);
        verify(storage).delete("objects/x");
        verify(repository).delete("AAAAA");
    }

    @Test
    void complete_isIdempotentWhenAlreadyReady() {
        when(repository.find("AAAAA")).thenReturn(Optional.of(share(ShareStatus.READY, false)));

        assertThat(service.complete("AAAAA").code()).isEqualTo("AAAAA");
        verify(storage, never()).objectSize(any());
    }

    // ---- large files ----

    private static final long MB = 1024L * 1024;

    @Test
    void create_lifetimeTiersBySize() {
        when(repository.createIfAbsent(any(), any(), any())).thenReturn(true);
        when(storage.startMultipartUpload(any())).thenReturn("upload-1");
        when(storage.presignUploadPart(any(), any(), org.mockito.ArgumentMatchers.anyInt(), anyLong(), any()))
                .thenReturn(new PresignedUpload(URI.create("https://r2/part"), Map.of()));

        // up to 50 MB: any option
        service.create(unprotected(50 * MB, null, "7d"));
        // over 50 MB up to 150 MB: a day at most
        assertStatus(() -> service.create(unprotected(50 * MB + 1, null, "7d")), HttpStatus.BAD_REQUEST);
        service.create(unprotected(100 * MB, null, "24h"));
        service.create(unprotected(150 * MB, null, "24h"));
        // over 150 MB: 3 hours at most
        assertStatus(() -> service.create(unprotected(150 * MB + 1, null, "24h")), HttpStatus.BAD_REQUEST);
        service.create(unprotected(400 * MB, null, "3h"));
        service.create(unprotected(400 * MB, null, "15m"));
    }

    @Test
    void create_smallFiles_getOneUploadUrl() {
        when(repository.createIfAbsent(any(), any(), any())).thenReturn(true);

        var upload = service.create(unprotected(ShareService.MULTIPART_THRESHOLD, null, null)).upload();

        assertThat(upload.url()).isNotNull();
        assertThat(upload.parts()).isNull();
        verify(storage, never()).startMultipartUpload(any());
    }

    @Test
    void create_bigFiles_getOneSignedUrlPerEqualPart_andALongerWindow() {
        when(repository.createIfAbsent(any(), any(), any())).thenReturn(true);
        when(storage.startMultipartUpload(any())).thenReturn("upload-1");
        when(storage.presignUploadPart(any(), any(), org.mockito.ArgumentMatchers.anyInt(), anyLong(), any()))
                .thenAnswer(i -> new PresignedUpload(URI.create("https://r2/part/" + i.getArgument(2)), Map.of()));
        long size = 20 * MB + 5;

        var upload = service.create(unprotected(size, null, null)).upload();

        ArgumentCaptor<Share> saved = ArgumentCaptor.forClass(Share.class);
        verify(repository).createIfAbsent(saved.capture(), eq(Duration.ofMinutes(150)), any());
        String key = saved.getValue().objectKey();
        assertThat(upload.url()).isNull();
        assertThat(upload.partSize()).isEqualTo(8 * MB);
        assertThat(upload.parts()).extracting(ShareDtos.UploadPart::number).containsExactly(1, 2, 3);
        assertThat(upload.parts().get(2).url()).hasToString("https://r2/part/3");
        verify(storage).presignUploadPart(key, "upload-1", 1, 8 * MB, Duration.ofHours(2));
        verify(storage).presignUploadPart(key, "upload-1", 2, 8 * MB, Duration.ofHours(2));
        verify(storage).presignUploadPart(key, "upload-1", 3, 4 * MB + 5, Duration.ofHours(2));
        // remembered so the cleanup job can abort it if it is never finished
        verify(repository).rememberMultipart(key, "upload-1", ShareService.MULTIPART_RECORD_TTL);
        assertThat(ShareService.partCount(size)).isEqualTo(3);
        assertThat(ShareService.partCount(16 * MB)).isEqualTo(2);
    }

    @Test
    void complete_bigFile_joinsThePartsFirst() {
        Share big = withSize(share(ShareStatus.PENDING, false), 20 * MB);
        when(repository.find("AAAAA")).thenReturn(Optional.of(big));
        when(repository.multipartUploadId("objects/x")).thenReturn(Optional.of("upload-1"));
        when(storage.completeMultipartUpload("objects/x", "upload-1", 3)).thenReturn(true);
        when(storage.objectSize("objects/x")).thenReturn(Optional.of(20 * MB));
        when(repository.markReady(any(), any())).thenReturn(true);

        service.complete("AAAAA");

        verify(repository).forgetMultipart("objects/x");
        verify(repository).markReady(any(), any());
    }

    @Test
    void complete_bigFileWithMissingParts_isConflict_andCanBeRetried() {
        Share big = withSize(share(ShareStatus.PENDING, false), 20 * MB);
        when(repository.find("AAAAA")).thenReturn(Optional.of(big));
        when(repository.multipartUploadId("objects/x")).thenReturn(Optional.of("upload-1"));
        when(storage.completeMultipartUpload("objects/x", "upload-1", 3)).thenReturn(false);

        assertStatus(() -> service.complete("AAAAA"), HttpStatus.CONFLICT);
        verify(repository, never()).forgetMultipart(any());
        verify(repository, never()).markReady(any(), any());
        verify(storage, never()).delete(any());
    }

    private static Share withSize(Share s, long size) {
        return new Share(s.code(), s.objectKey(), size, s.status(), s.remaining(), s.passwordProtected(),
                s.authHash(), s.salt(), s.encMeta(), s.fileKey(), s.failedAttempts(), s.lifetime(), s.expiresAt());
    }

    // ---- info / download ----

    @Test
    void invalidOrPendingCodes_lookExactlyLikeUnknownCodes() {
        when(repository.find("AAAAA")).thenReturn(Optional.of(share(ShareStatus.PENDING, false)));

        assertStatus(() -> service.info("AAAAA"), HttpStatus.NOT_FOUND);
        assertStatus(() -> service.info("O0IL1"), HttpStatus.NOT_FOUND);
        assertStatus(() -> service.info("ZZZZZ"), HttpStatus.NOT_FOUND);
        verify(repository, never()).find("O0IL1");
    }

    @Test
    void download_unprotected_returnsUrlAndKey() {
        when(repository.find("AAAAA")).thenReturn(Optional.of(share(ShareStatus.READY, false)));
        when(repository.consumeDownload("AAAAA", NOW.plus(ShareService.deleteGrace(share(ShareStatus.READY, false).size()))))
                .thenReturn(OptionalInt.of(0));

        var response = service.download("AAAAA", null, NOT_HUMAN);

        assertThat(response.url()).isEqualTo(URI.create("https://r2/get"));
        assertThat(response.fileKey()).isEqualTo("key");
        assertThat(response.downloadsLeft()).isZero();
        verify(storage).presignDownload("objects/x", ShareService.DOWNLOAD_URL_TTL);
    }

    @Test
    void download_protected_wrongToken_isUnauthorizedAndDoesNotConsume() {
        when(repository.find("AAAAA")).thenReturn(Optional.of(share(ShareStatus.READY, true)));
        when(encoder.matches("bad", "argon-hash")).thenReturn(false);

        assertStatus(() -> service.download("AAAAA", new DownloadRequest("bad"), NOT_HUMAN), HttpStatus.UNAUTHORIZED);
        assertStatus(() -> service.download("AAAAA", null, NOT_HUMAN), HttpStatus.UNAUTHORIZED);
        verify(repository, never()).consumeDownload(any(), any());
    }

    @Test
    void download_lostRace_isNotFound() {
        when(repository.find("AAAAA")).thenReturn(Optional.of(share(ShareStatus.READY, false)));
        when(repository.consumeDownload(any(), any())).thenReturn(OptionalInt.empty());

        assertStatus(() -> service.download("AAAAA", null, NOT_HUMAN), HttpStatus.NOT_FOUND);
        verify(storage, never()).presignDownload(any(), any());
    }

    // ---- the uploader's own share ("My files") ----

    @Test
    void create_givesTheUploaderAnOwnerToken_andStoresOnlyItsHash() {
        when(repository.createIfAbsent(any(), any(), any())).thenReturn(true);

        var response = service.create(unprotected(10, null, null));

        ArgumentCaptor<String> storedHash = ArgumentCaptor.forClass(String.class);
        verify(repository).createIfAbsent(any(), any(), storedHash.capture());
        assertThat(response.ownerToken()).hasSizeGreaterThanOrEqualTo(43);
        assertThat(storedHash.getValue()).isNotEqualTo(response.ownerToken());
        assertThat(OwnerTokens.matches(response.ownerToken(), storedHash.getValue())).isTrue();
    }

    @Test
    void ownerStatus_needsTheRightToken() {
        when(repository.ownerHash("AAAAA")).thenReturn(Optional.of(OwnerTokens.hash("owner-secret")));
        when(repository.find("AAAAA")).thenReturn(Optional.of(share(ShareStatus.READY, false)));

        var status = service.ownerStatus("aaaaa", "owner-secret");
        assertThat(status.status()).isEqualTo(ShareStatus.READY);
        assertThat(status.downloadsLeft()).isEqualTo(1);

        assertStatus(() -> service.ownerStatus("AAAAA", "someone-else"), HttpStatus.NOT_FOUND);
        assertStatus(() -> service.ownerStatus("AAAAA", null), HttpStatus.NOT_FOUND);
    }

    @Test
    void deleteNow_removesTheShareAndTheFile() {
        when(repository.ownerHash("AAAAA")).thenReturn(Optional.of(OwnerTokens.hash("owner-secret")));
        when(repository.deleteNow("AAAAA", NOW)).thenReturn(Optional.of("objects/x"));

        service.deleteNow("AAAAA", "owner-secret");

        verify(storage).delete("objects/x");
        verify(repository).removeFromExpiryIndexIfDue("objects/x", NOW);
    }

    @Test
    void deleteNow_withAWrongToken_deletesNothing() {
        when(repository.ownerHash("AAAAA")).thenReturn(Optional.of(OwnerTokens.hash("owner-secret")));

        assertStatus(() -> service.deleteNow("AAAAA", "guess"), HttpStatus.NOT_FOUND);
        verify(repository, never()).deleteNow(any(), any());
        verify(storage, never()).delete(any());
    }

    @Test
    void deleteNow_whenR2IsDown_stillEndsTheShare_andLeavesTheFileToCleanup() {
        when(repository.ownerHash("AAAAA")).thenReturn(Optional.of(OwnerTokens.hash("owner-secret")));
        when(repository.deleteNow("AAAAA", NOW)).thenReturn(Optional.of("objects/x"));
        org.mockito.Mockito.doThrow(new RuntimeException("R2 down")).when(storage).delete("objects/x");

        service.deleteNow("AAAAA", "owner-secret");

        // the object stays due in expiry:index, so ExpiredObjectCleaner deletes it later
        verify(repository, never()).removeFromExpiryIndexIfDue(any(), any());
    }

    // ---- wrong passwords on one file (all IPs together) ----

    @Test
    void wrongPassword_isCountedOnTheFile() {
        when(repository.find("AAAAA")).thenReturn(Optional.of(share(ShareStatus.READY, true)));
        when(encoder.matches("bad", "argon-hash")).thenReturn(false);

        assertStatus(() -> service.download("AAAAA", new DownloadRequest("bad"), NOT_HUMAN), HttpStatus.UNAUTHORIZED);

        verify(repository).recordFailedAttempt("AAAAA");
    }

    @Test
    void manyWrongPasswordsOnAFile_requireTurnstile_butNeverLockIt() {
        when(repository.find("AAAAA")).thenReturn(Optional.of(withFailures(share(ShareStatus.READY, true), 100)));
        when(encoder.matches("good", "argon-hash")).thenReturn(true);
        when(repository.consumeDownload(any(), any())).thenReturn(OptionalInt.of(0));

        // No proof of a human: stopped before the password is even checked or counted
        assertStatus(() -> service.download("AAAAA", new DownloadRequest("good"), NOT_HUMAN), HttpStatus.FORBIDDEN);
        verify(encoder, never()).matches(any(), any());
        verify(repository, never()).recordFailedAttempt(any());

        // A human with the right password still gets the file
        assertThat(service.download("AAAAA", new DownloadRequest("good"), HUMAN).url()).isNotNull();
    }

    @Test
    void belowTheThreshold_noTurnstileIsAsked() {
        when(repository.find("AAAAA")).thenReturn(Optional.of(withFailures(share(ShareStatus.READY, true), 99)));
        when(encoder.matches("good", "argon-hash")).thenReturn(true);
        when(repository.consumeDownload(any(), any())).thenReturn(OptionalInt.of(0));

        HumanCheck mustNotBeAsked = () -> {
            throw new AssertionError("Turnstile checked below the threshold");
        };
        assertThat(service.download("AAAAA", new DownloadRequest("good"), mustNotBeAsked).url()).isNotNull();
    }

    private static Share withFailures(Share s, int failures) {
        return new Share(s.code(), s.objectKey(), s.size(), s.status(), s.remaining(), s.passwordProtected(),
                s.authHash(), s.salt(), s.encMeta(), s.fileKey(), failures, s.lifetime(), s.expiresAt());
    }

    private static CreateShareRequest unprotected(long size, Integer downloads, String expiry) {
        return new CreateShareRequest(size, downloads, expiry, false, "meta", null, null, "key");
    }

    private static Share share(ShareStatus status, boolean protectedShare) {
        return new Share("AAAAA", "objects/x", 100, status, 1, protectedShare,
                protectedShare ? "argon-hash" : null, protectedShare ? "salt" : null, "meta",
                protectedShare ? null : "key", 0, Duration.ofHours(1), NOW.plus(Duration.ofMinutes(15)));
    }

    private static void assertStatus(Runnable call, HttpStatus status) {
        assertThatThrownBy(call::run)
                .isInstanceOfSatisfying(ErrorResponseException.class,
                        e -> assertThat(e.getStatusCode()).isEqualTo(status));
    }

    @Test
    void lastDownloadGrace_growsWithTheFile_soSlowDownloadsFinish() {
        assertThat(ShareService.deleteGrace(0)).isEqualTo(Duration.ofMinutes(2));
        assertThat(ShareService.deleteGrace(1024)).isEqualTo(Duration.ofMinutes(2));
        assertThat(ShareService.deleteGrace(4L * 1024 * 1024)).isEqualTo(Duration.ofMinutes(2));
        assertThat(ShareService.deleteGrace(4L * 1024 * 1024 + 1)).isEqualTo(Duration.ofMinutes(3));
        assertThat(ShareService.deleteGrace(50L * 1024 * 1024)).isEqualTo(Duration.ofMinutes(25));
        assertThat(ShareService.deleteGrace(100L * 1024 * 1024)).isEqualTo(Duration.ofMinutes(50));
        // the largest file (500 MB) would need 250 minutes: capped at 4 hours, nothing ever waits longer
        assertThat(ShareService.deleteGrace(ShareDtos.MAX_FILE_SIZE)).isEqualTo(Duration.ofHours(4));
        assertThat(ShareService.deleteGrace(Long.MAX_VALUE / 2)).isEqualTo(Duration.ofHours(4));
    }

    @Test
    void bigUploads_getMoreTime() {
        assertThat(ShareService.uploadWindow(100L * MB)).isEqualTo(Duration.ofHours(2));
        assertThat(ShareService.uploadWindow(100L * MB + 1)).isEqualTo(Duration.ofHours(4));
        assertThat(ShareService.multipartPendingTtl(500L * MB)).isEqualTo(Duration.ofMinutes(270));
    }
}
