# 5. Chunked encryption and multipart upload for large files

## Context

Raising the limit from 30 MB to 100 MB. The browser used to read the whole file, encrypt it in one call and send one Blob: three copies of the file in memory at once. Measured on a 99 MB file in Chromium: 373 MB of extra memory, enough to crash the tab on many phones. One large PUT also restarts from zero if the connection drops.

## Decision

- **Format 2** (`frontend/src/lib/chunked.ts`): a 9-byte header (version, 8 random bytes), then one AES-256-GCM chunk per 8 MB of plaintext. Nonce = random prefix + chunk index; additional data = version + "is last". The tag of every chunk therefore also authenticates its position and the end of the file.
- **Multipart upload** to R2 for files over 16 MB: the API starts the upload and returns one presigned URL per 8 MB part (exact size signed in, valid 45 min). The browser cuts the encrypted stream into equal parts and uploads 3 at a time, retrying a failed part alone. On `/complete` the API lists the parts in R2 and joins them, so the browser never needs to read ETags (no extra CORS rule).
- **Streaming download**: chunks are decrypted as they arrive and turned into Blobs at once.
- **Rules**: files over 50 MB may live at most 1 hour and count against a separate limit of 3 per IP per hour. The upload id is kept in Redis (`mpu:{objectKey}`) so the cleanup job can abort unfinished uploads; an R2 lifecycle rule aborts anything left after 1 day.

## Consequences

- Same 99 MB file: 74 MB extra memory instead of 373 MB. A real 99 MB round trip through R2 matched byte for byte.
- Encryption speed is unchanged (the network dominates), and small files keep a single PUT.
- The format changed; this was done before the first deploy, so no old files exist that need the previous format.
- More code in the upload path, covered by unit tests (tampering, reordering, truncation, retries), real R2 integration tests and a 60 MB Playwright test.
