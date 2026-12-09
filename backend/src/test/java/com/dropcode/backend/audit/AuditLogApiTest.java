package com.dropcode.backend.audit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.connection.stream.RecordId;
import org.springframework.data.redis.connection.stream.StreamRecords;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.dropcode.backend.TestcontainersConfiguration;
import com.dropcode.backend.security.ClientIpResolver;
import com.dropcode.backend.storage.PresignedUpload;
import com.dropcode.backend.storage.StorageService;
import com.jayway.jsonpath.JsonPath;

@SpringBootTest(properties = {
        "dropcode.admin.token=" + AuditLogApiTest.ADMIN_TOKEN,
        // as behind Cloudflare in production: client IP and country come from its headers
        "dropcode.abuse.trust-cloudflare-header=true"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfiguration.class)
class AuditLogApiTest {

    static final String ADMIN_TOKEN = "audit-admin-token-0123456789abcdef0123";
    private static final String IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
    private static final String WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private StringRedisTemplate redis;

    @Autowired
    private ClientIpResolver ips;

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
        when(storage.presignDownload(anyString(), any())).thenReturn(URI.create("https://r2.example/get"));
        when(storage.objectSize(anyString())).thenReturn(Optional.of(4096L));
    }

    private static MockHttpServletRequestBuilder from(MockHttpServletRequestBuilder request, String ip, String country, String ua) {
        return request.header("CF-Connecting-IP", ip).header("CF-IPCountry", country).header("User-Agent", ua);
    }

    private String share(String ip, String ua) throws Exception {
        String body = mvc.perform(from(post("/api/v1/shares"), ip, "SA", ua).contentType(MediaType.APPLICATION_JSON).content("""
                {"size":4096,"downloads":3,"expiry":"24h","protected":false,"encMeta":"bWV0YQ==","fileKey":"a2V5"}"""))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String code = JsonPath.read(body, "$.code");
        mvc.perform(from(post("/api/v1/shares/{code}/complete", code), ip, "SA", ua)).andExpect(status().isOk());
        return code;
    }

    @Test
    void recordsWhoUploadedAndWhoDownloaded_withCountryAndDevice() throws Exception {
        String code = share("203.0.113.7", IPHONE);
        mvc.perform(from(post("/api/v1/shares/{code}/download", code), "198.51.100.4", "AE", WINDOWS))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/admin/audit").param("q", code.toLowerCase()).header("X-Admin-Token", ADMIN_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                // newest first
                .andExpect(jsonPath("$[0].type").value("DOWNLOADED"))
                .andExpect(jsonPath("$[0].ip").value("198.51.100.4"))
                .andExpect(jsonPath("$[0].country").value("AE"))
                .andExpect(jsonPath("$[0].device").value("Chrome · Windows · desktop"))
                .andExpect(jsonPath("$[0].remaining").value(2))
                .andExpect(jsonPath("$[1].type").value("UPLOADED"))
                .andExpect(jsonPath("$[2].type").value("CREATED"))
                .andExpect(jsonPath("$[2].ip").value("203.0.113.7"))
                .andExpect(jsonPath("$[2].country").value("SA"))
                .andExpect(jsonPath("$[2].device").value("Safari · iOS · mobile"))
                .andExpect(jsonPath("$[2].size").value(4096))
                .andExpect(jsonPath("$[2].expiry").value("24h"))
                .andExpect(jsonPath("$[2].downloads").value(3))
                .andExpect(jsonPath("$[2].passwordProtected").value(false))
                .andExpect(jsonPath("$[2].shareId").exists());

        // searching by the downloader's IP finds only what that IP did
        mvc.perform(get("/api/v1/admin/audit").param("q", "198.51.100.4").header("X-Admin-Token", ADMIN_TOKEN))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].type").value("DOWNLOADED"));
    }

    @Test
    void recordsWrongPasswords_deletes_andReports() throws Exception {
        String body = mvc.perform(from(post("/api/v1/shares"), "203.0.113.8", "SA", IPHONE).contentType(MediaType.APPLICATION_JSON).content("""
                {"size":4096,"protected":true,"encMeta":"bWV0YQ==","authToken":"Z29vZA==","salt":"c2FsdA=="}"""))
                .andReturn().getResponse().getContentAsString();
        String code = JsonPath.read(body, "$.code");
        String ownerToken = JsonPath.read(body, "$.ownerToken");
        mvc.perform(from(post("/api/v1/shares/{code}/complete", code), "203.0.113.8", "SA", IPHONE));
        mvc.perform(from(post("/api/v1/shares/{code}/download", code), "192.0.2.66", "US", WINDOWS)
                .contentType(MediaType.APPLICATION_JSON).content("{\"authToken\":\"YmFk\"}")).andExpect(status().isUnauthorized());
        mvc.perform(from(post("/api/v1/reports"), "192.0.2.77", "GB", WINDOWS).contentType(MediaType.APPLICATION_JSON)
                .content("{\"code\":\"%s\",\"reason\":\"SCAM\"}".formatted(code))).andExpect(status().isAccepted());
        mvc.perform(from(delete("/api/v1/shares/{code}", code), "203.0.113.8", "SA", IPHONE).header("X-Owner-Token", ownerToken))
                .andExpect(status().isNoContent());

        mvc.perform(get("/api/v1/admin/audit").param("q", code).header("X-Admin-Token", ADMIN_TOKEN))
                .andExpect(jsonPath("$[0].type").value("OWNER_DELETED"))
                .andExpect(jsonPath("$[1].type").value("REPORTED"))
                .andExpect(jsonPath("$[1].ip").value("192.0.2.77"))
                .andExpect(jsonPath("$[2].type").value("WRONG_PASSWORD"))
                .andExpect(jsonPath("$[2].ip").value("192.0.2.66"))
                .andExpect(jsonPath("$[2].passwordProtected").value(true));
    }

    @Test
    void exportsCsv_thatExcelCannotRunAsFormulas() throws Exception {
        share("203.0.113.9", "=HYPERLINK(\"http://evil\")");

        String csv = mvc.perform(get("/api/v1/admin/audit.csv").header("X-Admin-Token", ADMIN_TOKEN))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);

        assertThat(csv).startsWith("﻿time,event,code,share_id,ip");
        assertThat(csv.lines().count()).isEqualTo(3);
        assertThat(csv).contains("\"203.0.113.9\"", "\"UPLOADED\"", "\"'=HYPERLINK(\"\"http://evil\"\")\"");
    }

    @Test
    void needsTheAdminToken() throws Exception {
        mvc.perform(get("/api/v1/admin/audit")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/admin/audit.csv").header("X-Admin-Token", "wrong")).andExpect(status().isNotFound());
    }

    @Test
    void keepsEverythingByDefault_andTrimsOnlyWithARetentionPeriod() {
        Instant now = Instant.parse("2027-06-01T00:00:00Z");
        long old = now.minus(Duration.ofDays(100)).toEpochMilli();
        long recent = now.minus(Duration.ofDays(10)).toEpochMilli();
        for (long at : new long[] {old, recent}) {
            redis.opsForStream().add(StreamRecords.newRecord().in(AuditLog.KEY).ofMap(Map.of("type", "CREATED"))
                    .withId(RecordId.of(at + "-0")));
        }

        new AuditLog(redis, ips, Clock.fixed(now, java.time.ZoneOffset.UTC), 0).trim();
        assertThat(redis.opsForStream().size(AuditLog.KEY)).isEqualTo(2);

        new AuditLog(redis, ips, Clock.fixed(now, java.time.ZoneOffset.UTC), 90).trim();
        assertThat(redis.opsForStream().size(AuditLog.KEY)).isEqualTo(1);
    }
}
