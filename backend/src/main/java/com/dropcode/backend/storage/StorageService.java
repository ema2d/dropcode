package com.dropcode.backend.storage;

import java.net.URI;
import java.time.Duration;
import java.util.Optional;

public interface StorageService {

    /** One PUT for the whole object (small files). */
    PresignedUpload presignUpload(String objectKey, long sizeBytes, Duration ttl);

    /** Starts a multipart upload (large files) and returns its upload id. */
    String startMultipartUpload(String objectKey);

    /** One PUT per part, with the part's exact size signed in. Part numbers start at 1. */
    PresignedUpload presignUploadPart(String objectKey, String uploadId, int partNumber, long sizeBytes, Duration ttl);

    /**
     * Joins the uploaded parts into the final object.
     *
     * @return false if not all {@code expectedParts} were uploaded (or the upload no longer exists)
     */
    boolean completeMultipartUpload(String objectKey, String uploadId, int expectedParts);

    /** Throws the parts away. Does nothing if the upload is already gone. */
    void abortMultipartUpload(String objectKey, String uploadId);

    URI presignDownload(String objectKey, Duration ttl);

    Optional<Long> objectSize(String objectKey);

    void delete(String objectKey);
}
