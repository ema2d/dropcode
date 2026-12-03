package com.dropcode.backend.security;

import org.springframework.stereotype.Component;

import jakarta.servlet.http.HttpServletRequest;

@Component
public class ClientIpResolver {

    static final String CF_CONNECTING_IP = "CF-Connecting-IP";

    private final boolean trustCloudflareHeader;

    ClientIpResolver(AbuseProperties props) {
        this.trustCloudflareHeader = props.trustCloudflareHeader();
    }

    public String resolve(HttpServletRequest request) {
        if (trustCloudflareHeader) {
            String header = request.getHeader(CF_CONNECTING_IP);
            if (header != null && isIpLiteral(header.trim())) {
                return header.trim();
            }
        }
        return request.getRemoteAddr();
    }

    /** IPv4 or IPv6 characters only, so the value is safe to use in rate-limit keys and logs. */
    static boolean isIpLiteral(String value) {
        return value.length() >= 2 && value.length() <= 45 && value.matches("[0-9a-fA-F:.]+");
    }
}
