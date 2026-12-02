package com.dropcode.backend.share;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.dropcode.backend.security.AbuseGuard;
import com.dropcode.backend.security.AdminAuth;
import com.dropcode.backend.security.ClientIpResolver;

import jakarta.servlet.http.HttpServletRequest;

/** Removes a reported share and its file right away. */
@RestController
class ShareAdminController {

    private final ShareService service;
    private final AbuseGuard guard;
    private final AdminAuth admin;
    private final ClientIpResolver ips;

    ShareAdminController(ShareService service, AbuseGuard guard, AdminAuth admin, ClientIpResolver ips) {
        this.service = service;
        this.guard = guard;
        this.admin = admin;
        this.ips = ips;
    }

    @DeleteMapping("/api/v1/admin/shares/{code}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable String code,
            @RequestHeader(name = AdminAuth.HEADER, required = false) String token, HttpServletRequest http) {
        guard.checkAdmin(ips.resolve(http));
        admin.require(token);
        if (!service.adminDelete(code)) {
            throw ShareErrors.notFound();
        }
    }
}
