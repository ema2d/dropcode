package com.dropcode.backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

class ProductionConfigCheckTest {

    private static final String GOOD_TOKEN = "a".repeat(64);
    private static final String GOOD_ORIGIN_SECRET = "b".repeat(64);

    private static AbuseProperties abuse(String turnstileSecret, boolean trustCloudflare) {
        return abuse(turnstileSecret, trustCloudflare, GOOD_ORIGIN_SECRET);
    }

    private static AbuseProperties abuse(String turnstileSecret, boolean trustCloudflare, String originSecret) {
        Map<String, String> values = new HashMap<>();
        values.put("dropcode.abuse.trust-cloudflare-header", String.valueOf(trustCloudflare));
        if (turnstileSecret != null) {
            values.put("dropcode.abuse.turnstile-secret-key", turnstileSecret);
        }
        if (originSecret != null) {
            values.put("dropcode.abuse.origin-secret", originSecret);
        }
        return new Binder(new MapConfigurationPropertySource(values)).bindOrCreate("dropcode.abuse", AbuseProperties.class);
    }

    @Test
    void realProductionSettings_pass() {
        assertThat(ProductionConfigCheck.problems(abuse("0x4AAA-real-secret", true), List.of("https://dropcode.app"), GOOD_TOKEN))
                .isEmpty();
        // no admin token at all is fine: admin is simply off
        assertThatCode(() -> new ProductionConfigCheck(abuse("0x4AAA-real-secret", true), List.of("https://dropcode.app"), ""))
                .doesNotThrowAnyException();
    }

    @Test
    void laptopDefaults_areRefused_withEveryProblemListed() {
        List<String> problems = ProductionConfigCheck.problems(abuse(null, false), List.of("http://localhost:5173"), "short");
        assertThat(problems).hasSize(4);
        assertThat(String.join("\n", problems))
                .contains("TURNSTILE_SECRET_KEY", "CORS_ALLOWED_ORIGINS", "TRUST_CLOUDFLARE_HEADER", "ADMIN_TOKEN");

        assertThatThrownBy(() -> new ProductionConfigCheck(abuse(null, false), List.of("http://localhost:5173"), "short"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageStartingWith("Unsafe production settings");
    }

    @Test
    void corsMustBeHttpsFrontendsOnly() {
        AbuseProperties ok = abuse("0x4AAA-real-secret", true);
        assertThat(ProductionConfigCheck.problems(ok, List.of(), "")).hasSize(1);
        assertThat(ProductionConfigCheck.problems(ok, List.of("*"), "")).hasSize(1);
        assertThat(ProductionConfigCheck.problems(ok, List.of("https://dropcode.app", "https://localhost"), "")).hasSize(1);
    }

    @Test
    void trustingCloudflare_needsTheOriginSecret() {
        for (String missing : new String[] { null, "", "too-short" }) {
            List<String> problems = ProductionConfigCheck.problems(abuse("0x4AAA-real-secret", true, missing),
                    List.of("https://dropcode.app"), GOOD_TOKEN);
            assertThat(problems).singleElement().asString().contains("ORIGIN_SECRET");
        }
    }
}
