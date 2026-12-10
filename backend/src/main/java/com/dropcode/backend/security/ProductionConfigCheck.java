package com.dropcode.backend.security;

import java.util.ArrayList;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Refuses to start in production ({@code SPRING_PROFILES_ACTIVE=prod}) with settings that are only
 * fine on a laptop. A failed start fails the Railway healthcheck, so the old version keeps running
 * instead of an unsafe new one.
 */
@Component
@Profile("prod")
class ProductionConfigCheck {

    ProductionConfigCheck(AbuseProperties abuse,
            @Value("${dropcode.cors.allowed-origins}") List<String> corsOrigins,
            @Value("${dropcode.admin.token:}") String adminToken) {
        List<String> problems = problems(abuse, corsOrigins, adminToken);
        if (!problems.isEmpty()) {
            throw new IllegalStateException("Unsafe production settings:\n - " + String.join("\n - ", problems));
        }
    }

    static List<String> problems(AbuseProperties abuse, List<String> corsOrigins, String adminToken) {
        List<String> problems = new ArrayList<>();
        if (AbuseProperties.TURNSTILE_TEST_SECRET.equals(abuse.turnstileSecretKey())) {
            problems.add("TURNSTILE_SECRET_KEY is Cloudflare's test secret, which lets every bot through. "
                    + "Set the real secret from the Turnstile dashboard.");
        }
        if (corsOrigins.isEmpty()) {
            problems.add("CORS_ALLOWED_ORIGINS is empty. Set the frontend address, e.g. https://example.com");
        }
        for (String origin : corsOrigins) {
            if (!origin.startsWith("https://") || origin.contains("localhost") || origin.contains("*")) {
                problems.add("CORS_ALLOWED_ORIGINS has \"" + origin + "\". Use only https:// frontend addresses, "
                        + "no localhost, no *.");
            }
        }
        if (!abuse.trustCloudflareHeader()) {
            problems.add("TRUST_CLOUDFLARE_HEADER is false. Behind Railway's proxy every visitor would share one IP "
                    + "and one rate limit. Put the API behind Cloudflare and set it to true.");
        }
        if (abuse.trustCloudflareHeader()
                && (abuse.originSecret() == null || abuse.originSecret().length() < OriginSecretFilter.MIN_SECRET_LENGTH)) {
            problems.add("ORIGIN_SECRET is missing or shorter than " + OriginSecretFilter.MIN_SECRET_LENGTH
                    + " characters. Without it anyone can reach the API around Cloudflare and fake their IP. "
                    + "Generate one with: openssl rand -hex 32, set it here and in the Cloudflare Transform Rule.");
        }
        if (adminToken != null && !adminToken.isBlank() && adminToken.length() < AdminAuth.MIN_TOKEN_LENGTH) {
            problems.add("ADMIN_TOKEN is shorter than " + AdminAuth.MIN_TOKEN_LENGTH
                    + " characters. Generate one with: openssl rand -hex 32");
        }
        return problems;
    }
}
