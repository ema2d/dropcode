package com.dropcode.backend.audit;

/** What happened to a share. Stored as its name in the log. */
public enum AuditEvent {
    /** Upload started: code handed out, the browser may now upload. */
    CREATED,
    /** Upload finished and checked: the file can be downloaded. */
    UPLOADED,
    DOWNLOADED,
    WRONG_PASSWORD,
    OWNER_DELETED,
    ADMIN_DELETED,
    REPORTED,
    /** The encrypted file was removed from R2 (expired, used up, deleted, or upload never finished). */
    FILE_REMOVED
}
