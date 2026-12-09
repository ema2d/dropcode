package com.dropcode.backend.storage;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * Integration test against the real R2 bucket (dropcode-dev).
 * Skipped unless R2 credentials are exported as environment variables, so CI stays offline.
 *
 * Run locally from backend/:
 *   set -a && source .env && set +a && ./gradlew test --tests '*R2StorageServiceIT'
 */
@SpringBootTest
@EnabledIfEnvironmentVariable(named = "R2_ACCESS_KEY_ID", matches = ".+")
class R2StorageServiceIT {

    @Autowired
    private StorageService storage;

    private final HttpClient http = HttpClient.newHttpClient();
    private final String objectKey = "objects/it-" + UUID.randomUUID();

    @AfterEach
    void cleanUp() {
        // Safety net: never leave test objects behind in the bucket
        storage.delete(objectKey);
    }

    @Test
    void uploadViaPresignedUrl_thenHeadAndDelete() throws Exception {
        byte[] body = "hello from dropcode IT".getBytes(StandardCharsets.UTF_8);

        PresignedUpload upload = storage.presignUpload(objectKey, body.length, Duration.ofMinutes(10));

        HttpRequest.Builder request = HttpRequest.newBuilder(upload.url())
                .PUT(HttpRequest.BodyPublishers.ofByteArray(body));
        upload.headers().forEach(request::header);

        HttpResponse<String> response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode())
                .as("R2 PUT response body: %s", response.body())
                .isEqualTo(200);

        assertThat(storage.objectSize(objectKey)).contains((long) body.length);

        storage.delete(objectKey);
        assertThat(storage.objectSize(objectKey)).isEmpty();
    }

    @Test
    void uploadWithWrongSize_isRejectedBySignature() throws Exception {
        byte[] body = "twelve bytes".getBytes(StandardCharsets.UTF_8);

        // Presign for 5 bytes, then try to send 12 -> signature mismatch
        PresignedUpload upload = storage.presignUpload(objectKey, 5, Duration.ofMinutes(10));

        HttpRequest.Builder request = HttpRequest.newBuilder(upload.url())
                .PUT(HttpRequest.BodyPublishers.ofByteArray(body));
        upload.headers().forEach(request::header);

        HttpResponse<String> response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(403);
        assertThat(storage.objectSize(objectKey)).isEmpty();
    }

    private static final int MB = 1024 * 1024;

    private int putPart(PresignedUpload part, byte[] body) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(part.url()).PUT(HttpRequest.BodyPublishers.ofByteArray(body));
        part.headers().forEach(request::header);
        return http.send(request.build(), HttpResponse.BodyHandlers.ofString()).statusCode();
    }

    @Test
    void multipartUpload_joinsEqualPartsIntoOneObject() throws Exception {
        // 8 MB + 8 MB + 1 KB, exactly how the browser cuts a large file
        byte[][] parts = {new byte[8 * MB], new byte[8 * MB], new byte[1024]};
        parts[2][0] = 42;
        String uploadId = storage.startMultipartUpload(objectKey);

        // not finished yet: only 2 of 3 parts
        for (int n = 1; n <= 2; n++) {
            assertThat(putPart(storage.presignUploadPart(objectKey, uploadId, n, parts[n - 1].length, Duration.ofMinutes(10)),
                    parts[n - 1])).isEqualTo(200);
        }
        assertThat(storage.completeMultipartUpload(objectKey, uploadId, 3)).isFalse();

        assertThat(putPart(storage.presignUploadPart(objectKey, uploadId, 3, 1024, Duration.ofMinutes(10)), parts[2]))
                .isEqualTo(200);
        assertThat(storage.completeMultipartUpload(objectKey, uploadId, 3)).isTrue();
        assertThat(storage.objectSize(objectKey)).contains(16L * MB + 1024);

        HttpResponse<byte[]> download = http.send(HttpRequest.newBuilder(storage.presignDownload(objectKey, Duration.ofSeconds(60))).build(),
                HttpResponse.BodyHandlers.ofByteArray());
        assertThat(download.body()).hasSize(16 * MB + 1024);
        assertThat(download.body()[16 * MB]).isEqualTo((byte) 42);
    }

    @Test
    void multipartPart_withWrongSize_isRejectedBySignature() throws Exception {
        String uploadId = storage.startMultipartUpload(objectKey);
        try {
            PresignedUpload part = storage.presignUploadPart(objectKey, uploadId, 1, 100, Duration.ofMinutes(10));
            assertThat(putPart(part, new byte[200])).isEqualTo(403);
        } finally {
            storage.abortMultipartUpload(objectKey, uploadId);
        }
    }

    @Test
    void abortedUpload_cannotBeCompleted_andAbortingTwiceIsHarmless() throws Exception {
        String uploadId = storage.startMultipartUpload(objectKey);
        assertThat(putPart(storage.presignUploadPart(objectKey, uploadId, 1, 10, Duration.ofMinutes(10)), new byte[10]))
                .isEqualTo(200);

        storage.abortMultipartUpload(objectKey, uploadId);
        storage.abortMultipartUpload(objectKey, uploadId);

        assertThat(storage.completeMultipartUpload(objectKey, uploadId, 1)).isFalse();
        assertThat(storage.objectSize(objectKey)).isEmpty();
    }
}
