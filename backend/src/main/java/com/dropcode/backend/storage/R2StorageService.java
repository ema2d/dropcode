package com.dropcode.backend.storage;

import java.net.URI;
import java.time.Duration;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.CompletedPart;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.NoSuchUploadException;
import software.amazon.awssdk.services.s3.model.Part;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

@Service
class R2StorageService implements StorageService {

    private static final Set<String> BROWSER_MANAGED_HEADERS = Set.of("host", "content-length");

    private final S3Client client;
    private final S3Presigner presigner;
    private final String bucket;

    R2StorageService(S3Client client, S3Presigner presigner, StorageProperties props) {
        this.client = client;
        this.presigner = presigner;
        this.bucket = props.bucket();
    }

    @Override
    public PresignedUpload presignUpload(String objectKey, long sizeBytes, Duration ttl) {
        var presigned = presigner.presignPutObject(r -> r
                .signatureDuration(ttl)
                .putObjectRequest(p -> p.bucket(bucket).key(objectKey).contentLength(sizeBytes)));

        return new PresignedUpload(URI.create(presigned.url().toString()), browserHeaders(presigned.signedHeaders()));
    }

    @Override
    public String startMultipartUpload(String objectKey) {
        return client.createMultipartUpload(r -> r.bucket(bucket).key(objectKey)).uploadId();
    }

    @Override
    public PresignedUpload presignUploadPart(String objectKey, String uploadId, int partNumber, long sizeBytes,
            Duration ttl) {
        var presigned = presigner.presignUploadPart(r -> r
                .signatureDuration(ttl)
                .uploadPartRequest(p -> p.bucket(bucket).key(objectKey).uploadId(uploadId)
                        .partNumber(partNumber).contentLength(sizeBytes)));
        return new PresignedUpload(URI.create(presigned.url().toString()), browserHeaders(presigned.signedHeaders()));
    }

    @Override
    public boolean completeMultipartUpload(String objectKey, String uploadId, int expectedParts) {
        try {
            // The part list comes from R2 itself, so the browser never has to report ETags
            List<Part> parts = client.listParts(r -> r.bucket(bucket).key(objectKey).uploadId(uploadId)).parts();
            if (parts.size() != expectedParts) {
                return false;
            }
            List<CompletedPart> completed = parts.stream()
                    .sorted(Comparator.comparingInt(Part::partNumber))
                    .map(p -> CompletedPart.builder().partNumber(p.partNumber()).eTag(p.eTag()).build())
                    .toList();
            client.completeMultipartUpload(r -> r.bucket(bucket).key(objectKey).uploadId(uploadId)
                    .multipartUpload(m -> m.parts(completed)));
            return true;
        } catch (NoSuchUploadException e) {
            return false;
        } catch (S3Exception e) {
            if (e.statusCode() == 404) {
                return false;
            }
            throw e;
        }
    }

    @Override
    public void abortMultipartUpload(String objectKey, String uploadId) {
        try {
            client.abortMultipartUpload(r -> r.bucket(bucket).key(objectKey).uploadId(uploadId));
        } catch (NoSuchUploadException e) {
            // already completed or aborted
        } catch (S3Exception e) {
            if (e.statusCode() != 404) {
                throw e;
            }
        }
    }

    /** Signed headers the browser must send itself (it sets Host and Content-Length on its own). */
    private static Map<String, String> browserHeaders(Map<String, List<String>> signed) {
        return signed.entrySet().stream()
                .filter(e -> !BROWSER_MANAGED_HEADERS.contains(e.getKey().toLowerCase()))
                .collect(Collectors.toMap(Map.Entry::getKey, e -> String.join(",", e.getValue())));
    }

    @Override
    public URI presignDownload(String objectKey, Duration ttl) {
        var presigned = presigner.presignGetObject(r -> r
                .signatureDuration(ttl)
                // Whatever Content-Type the uploader sent, R2 serves the bytes as a plain download,
                // never as a page a browser would render
                .getObjectRequest(g -> g.bucket(bucket).key(objectKey)
                        .responseContentType("application/octet-stream")
                        .responseContentDisposition("attachment")));
        return URI.create(presigned.url().toString());
    }

    @Override
    public Optional<Long> objectSize(String objectKey) {
        try {
            return Optional.of(client.headObject(r -> r.bucket(bucket).key(objectKey)).contentLength());
        } catch (NoSuchKeyException e) {
            return Optional.empty();
        } catch (S3Exception e) {
            if (e.statusCode() == 404) {
                return Optional.empty();
            }
            throw e;
        }
    }

    @Override
    public void delete(String objectKey) {
        client.deleteObject(r -> r.bucket(bucket).key(objectKey));
    }
}