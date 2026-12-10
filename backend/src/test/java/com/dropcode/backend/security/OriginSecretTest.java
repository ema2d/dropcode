package com.dropcode.backend.security;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import com.dropcode.backend.TestcontainersConfiguration;

/** With the origin secret set, only requests that came through Cloudflare (which adds it) get in. */
@SpringBootTest(properties = {
        "dropcode.abuse.trust-cloudflare-header=true",
        "dropcode.abuse.origin-secret=" + OriginSecretTest.SECRET })
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfiguration.class)
class OriginSecretTest {

    static final String SECRET = "test-origin-secret-0123456789abcdef0123456789";

    @Autowired
    private MockMvc mvc;

    @Test
    void requestsAroundCloudflare_areRefused_evenWithAFakeClientIp() throws Exception {
        mvc.perform(get("/api/v1/shares/ABC23").header("CF-Connecting-IP", "203.0.113.9"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(get("/api/v1/shares/ABC23").header(OriginSecretFilter.HEADER, "wrong-secret"))
                .andExpect(status().isForbidden());
        // a browser preflight that skipped Cloudflare is refused too
        mvc.perform(options("/api/v1/shares").header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isForbidden());
    }

    @Test
    void requestsThroughCloudflare_getIn() throws Exception {
        mvc.perform(get("/api/v1/shares/ABC23").header(OriginSecretFilter.HEADER, SECRET))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SHARE_NOT_FOUND"));
    }

    @Test
    void railwaysHealthcheck_needsNoSecret_butOnlyThatExactPath() throws Exception {
        mvc.perform(get("/actuator/health")).andExpect(status().isOk());
        mvc.perform(get("/actuator/health/liveness")).andExpect(status().isForbidden());
    }
}
