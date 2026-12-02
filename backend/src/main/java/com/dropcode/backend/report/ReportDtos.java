package com.dropcode.backend.report;

import java.time.Instant;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

final class ReportDtos {

    private ReportDtos() {
    }

    enum ReportReason {
        ILLEGAL, MALWARE, SCAM, COPYRIGHT, OTHER
    }

    /**
     * @param code    the share code being reported
     * @param details optional, what is wrong with the file
     * @param contact optional, how to reach the reporter (e-mail, X account)
     */
    record ReportRequest(
            @NotBlank @Size(max = 20) String code,
            @NotNull ReportReason reason,
            @Size(max = 1000) String details,
            @Size(max = 200) String contact) {
    }

    /** What the admin sees. */
    record ReportView(String id, String code, ReportReason reason, String details, String contact, Instant createdAt) {
    }
}
