package com.dropcode.backend.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

/** The defaults are security decisions; changing one should be deliberate (see docs/adr/0004). */
class AbusePropertiesTest {

    private static AbuseProperties bind(Map<String, String> values) {
        return new Binder(new MapConfigurationPropertySource(values)).bindOrCreate("dropcode.abuse", AbuseProperties.class);
    }

    @Test
    void defaults() {
        AbuseProperties props = bind(Map.of());

        assertThat(props.wrongPasswordsPer15Minutes()).isEqualTo(5);
        assertThat(props.shareFailuresBeforeCaptcha()).isEqualTo(100);
        assertThat(props.ownerRequestsPerMinute()).isEqualTo(60);
        assertThat(props.createsPerHour()).isEqualTo(10);
        assertThat(props.lookupsPerMinute()).isEqualTo(10);
        assertThat(props.lookupsPerHour()).isEqualTo(50);
        assertThat(props.badCodesBeforeCaptcha()).isEqualTo(3);
        assertThat(props.trustCloudflareHeader()).isFalse();
    }

    @Test
    void canBeChangedPerEnvironment() {
        AbuseProperties props = bind(Map.of("dropcode.abuse.wrong-passwords-per15-minutes", "20"));

        assertThat(props.wrongPasswordsPer15Minutes()).isEqualTo(20);
    }
}
