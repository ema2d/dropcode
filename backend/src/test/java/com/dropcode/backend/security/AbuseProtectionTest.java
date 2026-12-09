package com.dropcode.backend.security;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.notNullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URI;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.dropcode.backend.TestcontainersConfiguration;
import com.dropcode.backend.storage.PresignedUpload;
import com.dropcode.backend.storage.StorageService;
import com.jayway.jsonpath.JsonPath;

/** Rate limits, captcha, password limit, CORS and security headers — through the real HTTP stack. */
@SpringBootTest(properties = {
        "dropcode.abuse.creates-per-hour=2",
        "dropcode.abuse.large-creates-per-hour=1",
        "dropcode.abuse.lookups-per-minute=6",
        "dropcode.abuse.wrong-passwords-per15-minutes=2",
        "dropcode.abuse.share-failures-before-captcha=3"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfiguration.class)
class AbuseProtectionTest {

    private static final String UNPROTECTED = """
            {"size":1234,"protected":false,"encMeta":"bWV0YQ==","fileKey":"a2V5"}""";
    private static final String PROTECTED = """
            {"size":1234,"downloads":10,"protected":true,"encMeta":"bWV0YQ==",
             "authToken":"Z29vZA==","salt":"c2FsdA=="}""";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private StringRedisTemplate redis;

    @MockitoBean
    private StorageService storage;

    @MockitoBean
    private TurnstileVerifier turnstile;

    @BeforeEach
    void setUp() {
        redis.execute(connection -> {
            connection.serverCommands().flushAll();
            return null;
        }, true);
        when(storage.presignUpload(anyString(), anyLong(), any()))
                .thenReturn(new PresignedUpload(URI.create("https://r2.example/put"), Map.of()));
        when(storage.presignDownload(anyString(), any())).thenReturn(URI.create("https://r2.example/get"));
        when(storage.startMultipartUpload(anyString())).thenReturn("upload-1");
        when(storage.presignUploadPart(anyString(), anyString(), org.mockito.ArgumentMatchers.anyInt(), anyLong(), any()))
                .thenReturn(new PresignedUpload(URI.create("https://r2.example/part"), Map.of()));
        when(storage.objectSize(anyString())).thenReturn(Optional.of(1234L));
        when(turnstile.verify(eq("good"), anyString())).thenReturn(true);
    }

    @Test
    void largeFilesHaveTheirOwnSmallerLimit() throws Exception {
        String large = """
                {"size":60000000,"expiry":"1h","protected":false,"encMeta":"bWV0YQ==","fileKey":"a2V5"}""";
        create(large, "10.0.9.1");

        // a second large file in the same hour is refused (limit 1 in this test)
        mvc.perform(jsonPost("/api/v1/shares", large).with(ip("10.0.9.1")))
                .andExpect(status().isTooManyRequests());
        // ...but a small file is still fine (the general limit is 2 and one is used)
        create(UNPROTECTED, "10.0.9.1");
    }

    @Test
    void createsAreLimitedPerIp() throws Exception {
        create(UNPROTECTED, "10.0.0.1");
        create(UNPROTECTED, "10.0.0.1");

        mvc.perform(jsonPost("/api/v1/shares", UNPROTECTED).with(ip("10.0.0.1")))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", notNullValue()))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));

        // Another IP is not affected
        create(UNPROTECTED, "10.0.0.2");
    }

    @Test
    void lookupsAreLimitedPerMinute() throws Exception {
        String code = readyShare(UNPROTECTED, "10.0.1.1");

        for (int i = 0; i < 6; i++) {
            mvc.perform(get("/api/v1/shares/{code}", code).with(ip("10.0.1.2"))).andExpect(status().isOk());
        }
        mvc.perform(get("/api/v1/shares/{code}", code).with(ip("10.0.1.2")))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void captchaIsRequiredAfterThreeUnknownCodes() throws Exception {
        String ip = "10.0.2.1";
        for (int i = 0; i < 3; i++) {
            mvc.perform(get("/api/v1/shares/ZZZZZ").with(ip(ip))).andExpect(status().isNotFound());
        }

        mvc.perform(get("/api/v1/shares/ZZZZZ").with(ip(ip)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("CAPTCHA_REQUIRED"));
        mvc.perform(get("/api/v1/shares/ZZZZZ").with(ip(ip)).header("X-Turnstile-Token", "bad"))
                .andExpect(status().isForbidden());

        // Solved: the request goes through (the code is still unknown, so 404)
        mvc.perform(get("/api/v1/shares/ZZZZZ").with(ip(ip)).header("X-Turnstile-Token", "good"))
                .andExpect(status().isNotFound());
    }

    @Test
    void wrongPasswordsBlockTheIp_butNeverLockTheShareForOthers() throws Exception {
        String code = readyShare(PROTECTED, "10.0.3.1");
        String attacker = "10.0.3.2";

        for (int i = 0; i < 2; i++) {
            mvc.perform(jsonPost("/api/v1/shares/" + code + "/download", "{\"authToken\":\"YmFk\"}").with(ip(attacker)))
                    .andExpect(status().isUnauthorized());
        }
        // This IP must wait now, even with the right password
        mvc.perform(jsonPost("/api/v1/shares/" + code + "/download", "{\"authToken\":\"Z29vZA==\"}").with(ip(attacker)))
                .andExpect(status().isTooManyRequests());

        // Everyone else can still download
        mvc.perform(jsonPost("/api/v1/shares/" + code + "/download", "{\"authToken\":\"Z29vZA==\"}").with(ip("10.0.3.3")))
                .andExpect(status().isOk());
    }

    @Test
    void wrongPasswordsFromManyIps_makeTheFileAskForTurnstile_neverLockIt() throws Exception {
        String code = readyShare(PROTECTED, "10.0.4.1");
        String wrong = "{\"authToken\":\"YmFk\"}";
        String right = "{\"authToken\":\"Z29vZA==\"}";

        // three attackers, one guess each: no single IP reaches its own limit
        for (String attacker : new String[] {"10.0.4.2", "10.0.4.3", "10.0.4.4"}) {
            mvc.perform(jsonPost("/api/v1/shares/" + code + "/download", wrong).with(ip(attacker)))
                    .andExpect(status().isUnauthorized());
        }

        // the file has now had 3 wrong passwords: without Turnstile even the right password is stopped
        mvc.perform(jsonPost("/api/v1/shares/" + code + "/download", right).with(ip("10.0.4.5")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("CAPTCHA_REQUIRED"));

        // a real person solves it and downloads: the file was never locked
        mvc.perform(jsonPost("/api/v1/shares/" + code + "/download", right).with(ip("10.0.4.5"))
                        .header("X-Turnstile-Token", "good"))
                .andExpect(status().isOk());
    }

    @Test
    void oneTurnstileTokenServesBothChecksInTheSameRequest() throws Exception {
        String code = readyShare(PROTECTED, "10.0.5.1");
        String ip = "10.0.5.2";
        // this IP: 3 unknown codes (IP captcha) ...
        for (int i = 0; i < 3; i++) {
            mvc.perform(get("/api/v1/shares/ZZZZZ").with(ip(ip)));
        }
        // ... and the file: 3 wrong passwords from other IPs (file captcha)
        for (String other : new String[] {"10.0.5.3", "10.0.5.4", "10.0.5.5"}) {
            mvc.perform(jsonPost("/api/v1/shares/" + code + "/download", "{\"authToken\":\"YmFk\"}").with(ip(other)));
        }

        mvc.perform(jsonPost("/api/v1/shares/" + code + "/download", "{\"authToken\":\"Z29vZA==\"}").with(ip(ip))
                        .header("X-Turnstile-Token", "good"))
                .andExpect(status().isOk());
        // single-use tokens: Cloudflare must be asked only once for this request
        org.mockito.Mockito.verify(turnstile, org.mockito.Mockito.times(1)).verify(eq("good"), anyString());
    }

    @Test
    void myFiles_ownerCanSeeAndDeleteTheirShare_nobodyElseCan() throws Exception {
        String body = mvc.perform(jsonPost("/api/v1/shares", UNPROTECTED).with(ip("10.0.6.1")))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String code = JsonPath.read(body, "$.code");
        String ownerToken = JsonPath.read(body, "$.ownerToken");
        mvc.perform(post("/api/v1/shares/{code}/complete", code).with(ip("10.0.6.1"))).andExpect(status().isOk());

        mvc.perform(get("/api/v1/shares/{code}/owner", code).header("X-Owner-Token", ownerToken).with(ip("10.0.6.1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("READY"))
                .andExpect(jsonPath("$.downloadsLeft").value(1));
        mvc.perform(get("/api/v1/shares/{code}/owner", code).header("X-Owner-Token", "not-the-token").with(ip("10.0.6.2")))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/v1/shares/{code}", code).header("X-Owner-Token", "not-the-token").with(ip("10.0.6.2")))
                .andExpect(status().isNotFound());

        mvc.perform(delete("/api/v1/shares/{code}", code).header("X-Owner-Token", ownerToken).with(ip("10.0.6.1")))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/shares/{code}", code).with(ip("10.0.6.3"))).andExpect(status().isNotFound());
        verify(storage).delete(anyString());
    }

    @Test
    void myFiles_expiredEntriesDoNotCountAsGuessingCodes() throws Exception {
        String ip = "10.0.7.1";
        // a My files page asking about four shares that no longer exist
        for (int i = 0; i < 4; i++) {
            mvc.perform(get("/api/v1/shares/ZZZZZ/owner").header("X-Owner-Token", "t").with(ip(ip))).andExpect(status().isNotFound());
        }
        // no captcha for this IP: those were not guesses
        mvc.perform(get("/api/v1/shares/ZZZZZ").with(ip(ip))).andExpect(status().isNotFound());
    }

    @Test
    void corsAllowsDeleteWithTheOwnerHeader() throws Exception {
        mvc.perform(options("/api/v1/shares/ABC23")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "DELETE")
                        .header("Access-Control-Request-Headers", "X-Owner-Token"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Methods", containsString("DELETE")));
    }

    @Test
    void securityHeadersAreSet() throws Exception {
        mvc.perform(get("/api/v1/shares/ZZZZZ").secure(true))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Content-Security-Policy", containsString("default-src 'none'")))
                .andExpect(header().string("Strict-Transport-Security", containsString("max-age=31536000")));
    }

    @Test
    void corsAllowsOnlyTheFrontendOrigin() throws Exception {
        mvc.perform(options("/api/v1/shares")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));

        mvc.perform(options("/api/v1/shares")
                        .header("Origin", "https://evil.example")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isForbidden());
    }

    @Test
    void everythingOutsideTheApiIsDenied() throws Exception {
        mvc.perform(get("/actuator/env")).andExpect(status().isForbidden());
        mvc.perform(get("/actuator/health")).andExpect(status().isOk());
        // OpenAPI spec is public (used to generate frontend types)
        mvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paths['/api/v1/shares']").exists());
    }

    private String readyShare(String json, String ip) throws Exception {
        String code = create(json, ip);
        mvc.perform(post("/api/v1/shares/{code}/complete", code).with(ip(ip))).andExpect(status().isOk());
        return code;
    }

    private String create(String json, String ip) throws Exception {
        String body = mvc.perform(jsonPost("/api/v1/shares", json).with(ip(ip)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.code");
    }

    private static MockHttpServletRequestBuilder jsonPost(String url, String json) {
        return post(url).contentType(MediaType.APPLICATION_JSON).content(json);
    }

    private static RequestPostProcessor ip(String address) {
        return request -> {
            request.setRemoteAddr(address);
            return request;
        };
    }
}
