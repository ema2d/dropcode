package com.dropcode.backend.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;
import org.springframework.mock.web.MockHttpServletRequest;

class ClientIpResolverTest {

    private static ClientIpResolver resolver(boolean trustCloudflare) {
        AbuseProperties props = new Binder(new MapConfigurationPropertySource(
                Map.of("dropcode.abuse.trust-cloudflare-header", String.valueOf(trustCloudflare))))
                .bindOrCreate("dropcode.abuse", AbuseProperties.class);
        return new ClientIpResolver(props);
    }

    private static MockHttpServletRequest request(String cfHeader) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("10.0.0.9");
        if (cfHeader != null) {
            request.addHeader("CF-Connecting-IP", cfHeader);
        }
        return request;
    }

    @Test
    void ignoresTheHeaderUnlessTrusted() {
        assertThat(resolver(false).resolve(request("1.2.3.4"))).isEqualTo("10.0.0.9");
    }

    @Test
    void acceptsOnlyRealIpAddressesFromTheHeader() {
        ClientIpResolver trusting = resolver(true);
        assertThat(trusting.resolve(request("203.0.113.7"))).isEqualTo("203.0.113.7");
        assertThat(trusting.resolve(request(" 2001:db8::1 "))).isEqualTo("2001:db8::1");
        // anything else falls back to the connection's address
        assertThat(trusting.resolve(request("evil:key*"))).isEqualTo("10.0.0.9");
        assertThat(trusting.resolve(request("1.2.3.4\r\nX: y"))).isEqualTo("10.0.0.9");
        assertThat(trusting.resolve(request("x".repeat(100)))).isEqualTo("10.0.0.9");
        assertThat(trusting.resolve(request(null))).isEqualTo("10.0.0.9");
    }
}
