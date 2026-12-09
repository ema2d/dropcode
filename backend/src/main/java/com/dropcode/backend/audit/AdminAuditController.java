package com.dropcode.backend.audit;

import java.io.IOException;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.stream.Stream;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.dropcode.backend.audit.AuditLog.Entry;
import com.dropcode.backend.security.AdminAuth;
import com.dropcode.backend.security.ClientIpResolver;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/** The file log, for the admin only. */
@RestController
class AdminAuditController {

    static final int MAX_LIMIT = 1000;

    private final AuditLog audit;
    private final AdminAuth admin;
    private final ClientIpResolver ips;

    AdminAuditController(AuditLog audit, AdminAuth admin, ClientIpResolver ips) {
        this.audit = audit;
        this.admin = admin;
        this.ips = ips;
    }

    /** {@code q}: a code, an IP or a share id (empty = latest events). Newest first. */
    @GetMapping("/api/v1/admin/audit")
    List<Entry> search(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "300") int limit,
            @RequestHeader(name = AdminAuth.HEADER, required = false) String token, HttpServletRequest http) {
        admin.require(token, ips.resolve(http));
        return audit.search(q.length() > 100 ? "" : q, Math.clamp(limit, 1, MAX_LIMIT));
    }

    /** The whole log as CSV (opens in Excel / Numbers), newest first. */
    @GetMapping("/api/v1/admin/audit.csv")
    void export(@RequestHeader(name = AdminAuth.HEADER, required = false) String token, HttpServletRequest http,
            HttpServletResponse response) throws IOException {
        admin.require(token, ips.resolve(http));
        response.setContentType("text/csv; charset=UTF-8");
        response.setHeader("Content-Disposition", "attachment; filename=\"dropcode-file-log.csv\"");
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        PrintWriter out = response.getWriter();
        out.write('﻿'); // so Excel reads UTF-8 (Arabic device names, etc.)
        out.println("time,event,code,share_id,ip,country,device,size_bytes,password,expiry,downloads,downloads_left,user_agent");
        audit.forEach(e -> out.println(String.join(",", Stream.of(e.at(), e.type(), e.code(), e.shareId(), e.ip(),
                e.country(), e.device(), e.size(), e.passwordProtected(), e.expiry(), e.downloads(), e.remaining(),
                e.userAgent()).map(AdminAuditController::csv).toList())));
        out.flush();
    }

    /** Quotes a CSV cell; also defuses cells Excel would run as formulas (=, +, -, @). */
    static String csv(Object value) {
        if (value == null) {
            return "";
        }
        String s = value.toString();
        if (!s.isEmpty() && "=+-@".indexOf(s.charAt(0)) >= 0) {
            s = "'" + s;
        }
        return "\"" + s.replace("\"", "\"\"") + "\"";
    }
}
