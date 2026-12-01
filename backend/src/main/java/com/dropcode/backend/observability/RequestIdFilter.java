package com.dropcode.backend.observability;

import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Gives every request an id and writes one access-log line per request.
 * <ul>
 *   <li>The id comes from a well-formed {@code X-Request-Id} header (e.g. set by a proxy) or a new UUID.
 *       It goes into the logging MDC (so every log line of the request carries it), the response
 *       header and every error body, so a user can quote it and it can be found in the logs.</li>
 *   <li>The access log never contains a share code: {@code /api/v1/shares/K7M2Q} is logged as
 *       {@code /api/v1/shares/*****}, because a code in the logs is enough to download the file.
 *       No IP addresses either.</li>
 * </ul>
 * Runs before Spring Security, so rejected requests get an id and a log line too.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdFilter extends OncePerRequestFilter {

    public static final String HEADER = "X-Request-Id";
    public static final String MDC_KEY = "requestId";

    private static final Logger access = LoggerFactory.getLogger("dropcode.access");
    /** Only short, plain ids are trusted from outside (no log injection, no huge values). */
    private static final Pattern VALID_ID = Pattern.compile("^[A-Za-z0-9-]{8,64}$");
    private static final Pattern SHARE_CODE_PATH = Pattern.compile("^(/api/v1/shares/)[^/]+");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String requestId = incomingOrNew(request.getHeader(HEADER));
        long start = System.nanoTime();
        MDC.put(MDC_KEY, requestId);
        response.setHeader(HEADER, requestId);
        try {
            chain.doFilter(request, response);
        } finally {
            logAccess(request, response.getStatus(), (System.nanoTime() - start) / 1_000_000);
            MDC.remove(MDC_KEY);
        }
    }

    static String incomingOrNew(String header) {
        return header != null && VALID_ID.matcher(header).matches() ? header : UUID.randomUUID().toString();
    }

    static String maskPath(String path) {
        return SHARE_CODE_PATH.matcher(path).replaceFirst("$1*****");
    }

    private static void logAccess(HttpServletRequest request, int status, long durationMs) {
        String path = request.getRequestURI();
        if (path.startsWith("/actuator/health")) {
            return; // the platform's health checks would drown everything else
        }
        String masked = maskPath(path);
        access.atInfo()
                .addKeyValue("http.method", request.getMethod())
                .addKeyValue("url.path", masked)
                .addKeyValue("http.status", status)
                .addKeyValue("duration.ms", durationMs)
                .log("{} {} {} {}ms", request.getMethod(), masked, status, durationMs);
    }
}
