package com.dropcode.backend.observability;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.matchesPattern;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.dropcode.backend.TestcontainersConfiguration;
import com.dropcode.backend.storage.StorageService;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfiguration.class)
@ExtendWith(OutputCaptureExtension.class)
class ObservabilityTest {

    private static final String UUID_PATTERN = "^[0-9a-f-]{36}$";
    private static final String VALID_CREATE = """
            {"size":10,"protected":false,"encMeta":"bWV0YQ==","fileKey":"a2V5"}""";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private StringRedisTemplate redis;

    @MockitoBean
    private StorageService storage;

    @BeforeEach
    void flushRedis() {
        redis.execute(connection -> {
            connection.serverCommands().flushAll();
            return null;
        }, true);
    }

    @Test
    void everyResponseGetsARequestId_alsoOnesRejectedBySecurity() throws Exception {
        mvc.perform(get("/api/v1/shares/ZZZZZ")).andExpect(header().string("X-Request-Id", matchesPattern(UUID_PATTERN)));
        mvc.perform(get("/actuator/env")).andExpect(status().isForbidden())
                .andExpect(header().string("X-Request-Id", matchesPattern(UUID_PATTERN)));
    }

    @Test
    void wellFormedIncomingIdIsKept_badOnesAreReplaced() throws Exception {
        mvc.perform(get("/api/v1/shares/ZZZZZ").header("X-Request-Id", "proxy-id-1234"))
                .andExpect(header().string("X-Request-Id", "proxy-id-1234"));
        mvc.perform(get("/api/v1/shares/ZZZZZ").header("X-Request-Id", "bad id\nINFO fake log line"))
                .andExpect(header().string("X-Request-Id", matchesPattern(UUID_PATTERN)));
    }

    @Test
    void errorBodiesCarryTheSameRequestIdAsTheHeader() throws Exception {
        MvcResult result = mvc.perform(get("/api/v1/shares/ZZZZZ"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SHARE_NOT_FOUND"))
                .andReturn();
        String id = result.getResponse().getHeader("X-Request-Id");
        assertThat(result.getResponse().getContentAsString()).contains("\"requestId\":\"" + id + "\"");
    }

    @Test
    void knownErrorsKeepTheirStatus() throws Exception {
        // malformed JSON: still 400, not swallowed by the catch-all
        mvc.perform(post("/api/v1/shares").contentType(MediaType.APPLICATION_JSON).content("{not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.requestId").exists());
        // validation error
        mvc.perform(post("/api/v1/shares").contentType(MediaType.APPLICATION_JSON).content("""
                {"size":0,"protected":false,"encMeta":"bWV0YQ==","fileKey":"a2V5"}"""))
                .andExpect(status().isBadRequest());
    }

    @Test
    void unexpectedErrorsBecomeAGeneric500AndAreLoggedWithTheRequestId(CapturedOutput output) throws Exception {
        when(storage.presignUpload(anyString(), anyLong(), any()))
                .thenThrow(new IllegalStateException("secret internal detail"));

        MvcResult result = mvc.perform(post("/api/v1/shares").contentType(MediaType.APPLICATION_JSON).content(VALID_CREATE))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andReturn();

        String body = result.getResponse().getContentAsString();
        String id = result.getResponse().getHeader("X-Request-Id");
        assertThat(body).doesNotContain("secret internal detail").doesNotContain("IllegalStateException");
        assertThat(output).contains("Unhandled error").contains("secret internal detail").contains("[" + id + "]");
    }

    @Test
    void accessLogMasksShareCodes(CapturedOutput output) throws Exception {
        mvc.perform(get("/api/v1/shares/K7M2Q"));
        mvc.perform(post("/api/v1/shares/K7M2Q/download"));

        assertThat(output).contains("GET /api/v1/shares/***** 404").contains("POST /api/v1/shares/*****/download 404");
        assertThat(output).doesNotContain("K7M2Q");
    }

    @Test
    void healthChecksAreNotAccessLogged(CapturedOutput output) throws Exception {
        mvc.perform(get("/actuator/health")).andExpect(status().isOk());
        assertThat(output).doesNotContain("/actuator/health");
    }

    @Test
    void mdcIsClearedAfterTheRequest() throws Exception {
        mvc.perform(get("/api/v1/shares/ZZZZZ"));
        assertThat(MDC.get(RequestIdFilter.MDC_KEY)).isNull();
    }

    @Test
    void maskPathOnlyTouchesTheCodeSegment() {
        assertThat(RequestIdFilter.maskPath("/api/v1/shares")).isEqualTo("/api/v1/shares");
        assertThat(RequestIdFilter.maskPath("/api/v1/shares/ABC23/complete")).isEqualTo("/api/v1/shares/*****/complete");
        assertThat(RequestIdFilter.maskPath("/v3/api-docs")).isEqualTo("/v3/api-docs");
    }
}
