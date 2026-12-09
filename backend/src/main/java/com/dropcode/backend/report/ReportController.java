package com.dropcode.backend.report;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.dropcode.backend.audit.AuditEvent;
import com.dropcode.backend.audit.AuditLog;
import com.dropcode.backend.audit.AuditLog.Details;
import com.dropcode.backend.common.Problems;
import com.dropcode.backend.report.ReportDtos.ReportRequest;
import com.dropcode.backend.report.ReportDtos.ReportView;
import com.dropcode.backend.security.AbuseGuard;
import com.dropcode.backend.security.AdminAuth;
import com.dropcode.backend.security.ClientIpResolver;
import com.dropcode.backend.share.CodeGenerator;
import com.dropcode.backend.stats.Stats;
import com.dropcode.backend.stats.Stats.Metric;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

/**
 * "Report a file". A report never deletes anything by itself: anyone who has a code could
 * otherwise delete other people's files with a fake report. It is stored for the admin to review.
 */
@RestController
class ReportController {

    private static final Logger log = LoggerFactory.getLogger(ReportController.class);

    private final ReportRepository reports;
    private final CodeGenerator codes;
    private final AbuseGuard guard;
    private final AdminAuth admin;
    private final ClientIpResolver ips;
    private final TelegramNotifier telegram;
    private final Stats stats;
    private final AuditLog audit;

    ReportController(ReportRepository reports, CodeGenerator codes, AbuseGuard guard, AdminAuth admin,
            ClientIpResolver ips, TelegramNotifier telegram, Stats stats, AuditLog audit) {
        this.reports = reports;
        this.codes = codes;
        this.guard = guard;
        this.admin = admin;
        this.ips = ips;
        this.telegram = telegram;
        this.stats = stats;
        this.audit = audit;
    }

    /**
     * Always 202 for a well-formed code, whether or not the share exists: the answer must not
     * tell anyone which codes are in use.
     */
    @PostMapping("/api/v1/reports")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void report(@Valid @RequestBody ReportRequest request, HttpServletRequest http) {
        guard.checkReport(ips.resolve(http));
        String code = codes.normalize(request.code());
        if (!codes.isValid(code)) {
            throw Problems.of(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Invalid request", "This is not a valid code.");
        }
        String details = trim(request.details());
        String contact = trim(request.contact());
        String id = reports.add(code, request.reason(), details, contact);
        stats.count(Metric.REPORTS);
        audit.record(AuditEvent.REPORTED, Details.of(null, code));
        // WARN so it stands out in the logs; the code itself stays out of the logs
        log.warn("New report {} ({})", id, request.reason());
        if (telegram.enabled() && guard.allowReportAlert()) {
            telegram.newReport(code, request.reason(), details, contact);
        }
    }

    @GetMapping("/api/v1/admin/reports")
    List<ReportView> list(@RequestParam(defaultValue = "100") int limit,
            @RequestHeader(name = AdminAuth.HEADER, required = false) String token, HttpServletRequest http) {
        admin.require(token, ips.resolve(http));
        return reports.latest(Math.clamp(limit, 1, ReportRepository.MAX_REPORTS));
    }

    /** Dismiss a report once it has been handled. */
    @DeleteMapping("/api/v1/admin/reports/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void dismiss(@PathVariable String id,
            @RequestHeader(name = AdminAuth.HEADER, required = false) String token, HttpServletRequest http) {
        admin.require(token, ips.resolve(http));
        if (!id.matches("\\d{1,20}-\\d{1,20}") || !reports.delete(id)) {
            throw Problems.of(HttpStatus.NOT_FOUND, "NOT_FOUND", "Not found", "No report with this id.");
        }
    }

    private static String trim(String value) {
        return value == null ? null : value.strip();
    }
}
