package com.dropcode.backend.share;

import java.net.URI;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonProperty;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/** Request and response bodies for {@code /api/v1/shares}. */
final class ShareDtos {

    /** Largest encrypted file: 500 MB (was 100 MB until 2026-12). */
    static final long MAX_FILE_SIZE = 500L * 1024 * 1024;
    /** Above this (50 MB) only a few files may be uploaded per hour per IP, and they live at most 24 hours. */
    static final long LARGE_FILE_SIZE = 50L * 1024 * 1024;
    /** Above this (150 MB) a file lives at most 3 hours: very big files are for moving, not for storing. */
    static final long VERY_LARGE_FILE_SIZE = 150L * 1024 * 1024;
    private static final String BASE64 = "^[A-Za-z0-9+/=_-]*$";

    private ShareDtos() {
    }

    /**
     * @param downloads any whole number from 1 to 30 (default 1)
     * @param expiry    "15m", "1h", "24h" or "7d" (default "15m")
     * @param authToken protected only: last 32 bytes of the PBKDF2 output (Base64)
     * @param salt      protected only: PBKDF2 salt (Base64)
     * @param fileKey   unprotected only: random AES key (Base64)
     */
    record CreateShareRequest(
            @Positive @Max(MAX_FILE_SIZE) long size,
            Integer downloads,
            String expiry,
            @JsonProperty("protected") boolean passwordProtected,
            @NotBlank @Size(max = 2048) @Pattern(regexp = BASE64) String encMeta,
            @Size(max = 128) @Pattern(regexp = BASE64) String authToken,
            @Size(max = 64) @Pattern(regexp = BASE64) String salt,
            @Size(max = 128) @Pattern(regexp = BASE64) String fileKey) {
    }

    /**
     * Where the browser uploads the encrypted file. Small files: one PUT to {@code url}. Large files:
     * {@code url} is null and the file is cut into {@code partSize}-byte parts (the last one shorter),
     * each PUT to its own URL in {@code parts}.
     */
    record UploadTarget(URI url, Map<String, String> headers, Instant expiresAt, Long partSize, List<UploadPart> parts) {
    }

    record UploadPart(int number, URI url, Map<String, String> headers) {
    }

    /**
     * @param ownerToken secret for the uploader's device only: lets it see the share's status and
     *                   delete it early. The server keeps just its SHA-256 hash.
     */
    record CreateShareResponse(String code, UploadTarget upload, String ownerToken) {
    }

    /** What the uploader sees about their own share. */
    record OwnerStatusResponse(
            ShareStatus status,
            long size,
            Instant expiresAt,
            int downloadsLeft,
            @JsonProperty("protected") boolean passwordProtected) {
    }

    record CompleteShareResponse(String code, Instant expiresAt, int downloadsLeft) {
    }

    /**
     * {@code salt} is public: the downloader needs it to derive the key from the password.
     * <p>
     * {@code encMeta} + {@code fileKey} let the page show the file name before downloading, and are
     * sent <b>only for unprotected shares</b> (anyone with the code can download those anyway).
     * For protected shares they stay null: the encrypted name would let someone with the code test
     * passwords offline, with no rate limit, so the name is shown only after a real download.
     */
    record ShareInfoResponse(
            @JsonProperty("protected") boolean passwordProtected,
            long size,
            Instant expiresAt,
            String salt,
            String encMeta,
            String fileKey) {
    }

    record DownloadRequest(@Size(max = 128) @Pattern(regexp = BASE64) String authToken) {
    }

    record DownloadResponse(URI url, String encMeta, String fileKey, int downloadsLeft) {
    }
}
