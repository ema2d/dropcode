package com.dropcode.backend.security;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Only requests that came through Cloudflare reach the API. Railway's edge also answers for
 * {@code api.<domain>} when someone connects to it directly, and such a request could carry a fake
 * {@code CF-Connecting-IP} to dodge the per-IP limits and poison the file log. Cloudflare adds a
 * secret header to every request (a Transform Rule); without it the request is refused here, before
 * anything else runs. The healthcheck is exempt because Railway calls it directly.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class OriginSecretFilter extends OncePerRequestFilter {

    static final String HEADER = "X-Origin-Verify";
    static final int MIN_SECRET_LENGTH = 32;
    private static final String HEALTH = "/actuator/health";

    private final byte[] secret;

    OriginSecretFilter(AbuseProperties props) {
        String value = props.originSecret();
        this.secret = value == null || value.isBlank() ? null : value.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        // exact match on the raw path: nothing like /actuator/health/../api slips through
        return secret == null || HEALTH.equals(request.getRequestURI());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader(HEADER);
        // constant-time compare, so response timing reveals nothing about the secret
        if (header != null && MessageDigest.isEqual(secret, header.getBytes(StandardCharsets.UTF_8))) {
            chain.doFilter(request, response);
            return;
        }
        response.setStatus(HttpStatus.FORBIDDEN.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.getWriter().write("{\"status\":403,\"title\":\"Forbidden\",\"code\":\"FORBIDDEN\"}");
    }
}
