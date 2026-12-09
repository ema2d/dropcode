package com.dropcode.backend.report;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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

@SpringBootTest(properties = "dropcode.admin.token=" + ReportApiTest.ADMIN_TOKEN)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfiguration.class)
class ReportApiTest {

    static final String ADMIN_TOKEN = "test-admin-token-0123456789abcdef0123";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private StringRedisTemplate redis;

    @MockitoBean
    private StorageService storage;

    @BeforeEach
    void setUp() {
        redis.execute(connection -> {
            connection.serverCommands().flushAll();
            return null;
        }, true);
        when(storage.presignUpload(anyString(), anyLong(), any()))
                .thenReturn(new PresignedUpload(URI.create("https://r2.example/put"), Map.of()));
        when(storage.objectSize(anyString())).thenReturn(Optional.of(10L));
    }

    @Test
    void report_isAcceptedForAnyWellFormedCode_andNeverDeletesTheShare() throws Exception {
        String code = createShare("10.1.0.1");

        mvc.perform(json(post("/api/v1/reports"), """
                {"code":"%s","reason":"MALWARE","details":"  asks for my bank password  ","contact":"x.com/someone"}"""
                .formatted(code.toLowerCase())).with(ip("10.1.0.2")))
                .andExpect(status().isAccepted());
        // A code nobody uses gets the same answer: reports must not reveal which codes exist
        mvc.perform(json(post("/api/v1/reports"), "{\"code\":\"ZZZZZ\",\"reason\":\"OTHER\"}").with(ip("10.1.0.2")))
                .andExpect(status().isAccepted());

        // the reported file is still there until the admin decides
        mvc.perform(get("/api/v1/shares/{code}", code).with(ip("10.1.0.3"))).andExpect(status().isOk());

        mvc.perform(get("/api/v1/admin/reports").header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.1.0.9")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                // newest first
                .andExpect(jsonPath("$[0].code").value("ZZZZZ"))
                .andExpect(jsonPath("$[0].details").doesNotExist())
                .andExpect(jsonPath("$[1].code").value(code))
                .andExpect(jsonPath("$[1].reason").value("MALWARE"))
                .andExpect(jsonPath("$[1].details").value("asks for my bank password"))
                .andExpect(jsonPath("$[1].contact").value("x.com/someone"))
                .andExpect(jsonPath("$[1].createdAt").exists());
    }

    @Test
    void report_rejectsBadInput() throws Exception {
        mvc.perform(json(post("/api/v1/reports"), "{\"code\":\"not-a-code\",\"reason\":\"OTHER\"}").with(ip("10.1.1.1")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        mvc.perform(json(post("/api/v1/reports"), "{\"code\":\"ABC23\"}").with(ip("10.1.1.1")))
                .andExpect(status().isBadRequest());
        mvc.perform(json(post("/api/v1/reports"), "{\"code\":\"ABC23\",\"reason\":\"OTHER\",\"details\":\"%s\"}"
                .formatted("x".repeat(1001))).with(ip("10.1.1.1")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void report_isRateLimitedPerIp() throws Exception {
        for (int i = 0; i < 5; i++) {
            mvc.perform(json(post("/api/v1/reports"), "{\"code\":\"ABC23\",\"reason\":\"SCAM\"}").with(ip("10.1.2.1")))
                    .andExpect(status().isAccepted());
        }
        mvc.perform(json(post("/api/v1/reports"), "{\"code\":\"ABC23\",\"reason\":\"SCAM\"}").with(ip("10.1.2.1")))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
    }

    @Test
    void admin_withoutTheRightToken_looksLikeNothingIsThere() throws Exception {
        mvc.perform(get("/api/v1/admin/reports").with(ip("10.1.3.1"))).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/admin/reports").header("X-Admin-Token", "wrong").with(ip("10.1.3.1")))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/v1/admin/shares/ABC23").header("X-Admin-Token", "wrong").with(ip("10.1.3.1")))
                .andExpect(status().isNotFound());
    }

    @Test
    void admin_normalUseIsNeverLimited() throws Exception {
        for (int i = 0; i < 30; i++) {
            mvc.perform(get("/api/v1/admin/reports").header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.1.6.1")))
                    .andExpect(status().isOk());
        }
    }

    @Test
    void admin_tokenGuessingIsRateLimited() throws Exception {
        for (int i = 0; i < 10; i++) {
            mvc.perform(get("/api/v1/admin/reports").header("X-Admin-Token", "guess" + i).with(ip("10.1.4.1")));
        }
        mvc.perform(get("/api/v1/admin/reports").header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.1.4.1")))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void admin_deletesAReportedShare_andDismissesTheReport() throws Exception {
        String code = createShare("10.1.5.1");
        mvc.perform(json(post("/api/v1/reports"), "{\"code\":\"%s\",\"reason\":\"ILLEGAL\"}".formatted(code))
                .with(ip("10.1.5.2"))).andExpect(status().isAccepted());

        String body = mvc.perform(get("/api/v1/admin/reports").header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.1.5.9")))
                .andReturn().getResponse().getContentAsString();
        String reportId = JsonPath.read(body, "$[0].id");

        mvc.perform(delete("/api/v1/admin/shares/{code}", code).header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.1.5.9")))
                .andExpect(status().isNoContent());
        verify(storage).delete(anyString());
        mvc.perform(get("/api/v1/shares/{code}", code).with(ip("10.1.5.3"))).andExpect(status().isNotFound());
        // deleting again: already gone
        mvc.perform(delete("/api/v1/admin/shares/{code}", code).header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.1.5.9")))
                .andExpect(status().isNotFound());

        mvc.perform(delete("/api/v1/admin/reports/{id}", reportId).header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.1.5.9")))
                .andExpect(status().isNoContent());
        mvc.perform(delete("/api/v1/admin/reports/{id}", reportId).header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.1.5.9")))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/v1/admin/reports/{id}", "not-an-id").header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.1.5.9")))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/admin/reports").header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.1.5.9")))
                .andExpect(jsonPath("$.length()").value(0));
    }

    private String createShare(String ip) throws Exception {
        String body = mvc.perform(json(post("/api/v1/shares"), """
                {"size":10,"protected":false,"encMeta":"bWV0YQ==","fileKey":"a2V5"}""").with(ip(ip)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String code = JsonPath.read(body, "$.code");
        mvc.perform(post("/api/v1/shares/{code}/complete", code).with(ip(ip))).andExpect(status().isOk());
        return code;
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private static RequestPostProcessor ip(String address) {
        return request -> {
            request.setRemoteAddr(address);
            return request;
        };
    }
}
