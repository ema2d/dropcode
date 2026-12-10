package com.dropcode.backend.security;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Abuse limits, all per client IP.
 *
 * @param largeCreatesPerHour   uploads over 50 MB per IP and hour (they also count towards createsPerHour).
 * @param shareFailuresBeforeCaptcha wrong passwords on one file, from all IPs together, after which every
 *                              download of that file needs Turnstile. Stops guessing spread over many IPs
 *                              without ever locking the file for the people it was shared with.
 * @param reportsPerHour        "Report a file" submissions per IP and hour: enough for a real report, too few to spam.
 * @param eventsPerHour         anonymous app events (e.g. "installed") per IP and hour: enough for real use, useless for inflating the count.
 * @param reportAlertsPerHour   Telegram alerts per hour for all reports together; extra reports are still stored.
 * @param adminFailuresPer15Minutes wrong admin tokens per IP before that IP waits; correct use is never limited.
 * @param trustCloudflareHeader read the client IP from {@code CF-Connecting-IP}. Enable only when
 *                              every request reaches the app through Cloudflare, otherwise clients
 *                              could fake their IP.
 * @param turnstileSecretKey    Cloudflare Turnstile secret. The default is Cloudflare's public
 *                              "always passes" test key — set the real one in production.
 * @param originSecret          value Cloudflare adds to every request as {@code X-Origin-Verify}
 *                              (a Transform Rule). When set, requests without it are refused, so
 *                              nobody can reach the API around Cloudflare and fake
 *                              {@code CF-Connecting-IP}. Empty = check off (local development).
 */
@ConfigurationProperties(prefix = "dropcode.abuse")
public record AbuseProperties(
        @DefaultValue("10") int createsPerHour,
        @DefaultValue("3") int largeCreatesPerHour,
        @DefaultValue("10") int lookupsPerMinute,
        @DefaultValue("50") int lookupsPerHour,
        @DefaultValue("3") int badCodesBeforeCaptcha,
        @DefaultValue("5") int wrongPasswordsPer15Minutes,
        @DefaultValue("100") int shareFailuresBeforeCaptcha,
        @DefaultValue("60") int ownerRequestsPerMinute,
        @DefaultValue("5") int reportsPerHour,
        @DefaultValue("10") int adminFailuresPer15Minutes,
        @DefaultValue("20") int reportAlertsPerHour,
        @DefaultValue("5") int eventsPerHour,
        @DefaultValue("false") boolean trustCloudflareHeader,
        @DefaultValue(AbuseProperties.TURNSTILE_TEST_SECRET) String turnstileSecretKey,
        @DefaultValue("") String originSecret) {

    /** Cloudflare's documented test secret: every token passes. Never use in production. */
    public static final String TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA";
}
