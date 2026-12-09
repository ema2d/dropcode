package com.dropcode.backend.stats;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URI;
import java.time.LocalDate;
import java.time.ZoneId;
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
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.dropcode.backend.TestcontainersConfiguration;
import com.dropcode.backend.storage.PresignedUpload;
import com.dropcode.backend.storage.StorageService;
import com.jayway.jsonpath.JsonPath;

@SpringBootTest(properties = "dropcode.admin.token=" + AdminStatsApiTest.ADMIN_TOKEN)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfiguration.class)
class AdminStatsApiTest {

    static final String ADMIN_TOKEN = "stats-admin-token-0123456789abcdef0123";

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
        when(storage.presignDownload(anyString(), any())).thenReturn(URI.create("https://r2.example/get"));
        when(storage.objectSize(anyString())).thenReturn(Optional.of(1500L));
    }

    @Test
    void countsWhatHappenedToday_withoutCodesOrIps() throws Exception {
        String code = share("10.2.0.1", 3);
        share("10.2.0.1", 1);
        mvc.perform(post("/api/v1/shares/{code}/download", code).with(ip("10.2.0.2"))).andExpect(status().isOk());
        mvc.perform(post("/api/v1/reports").contentType(MediaType.APPLICATION_JSON)
                .content("{\"code\":\"ABC23\",\"reason\":\"OTHER\"}").with(ip("10.2.0.3"))).andExpect(status().isAccepted());
        for (int i = 0; i < 11; i++) { // the 11th lookup in a minute is blocked
            mvc.perform(get("/api/v1/shares/{code}", code).with(ip("10.2.0.4")));
        }

        String today = LocalDate.now(ZoneId.of("Asia/Riyadh")).toString();
        mvc.perform(get("/api/v1/admin/stats").param("days", "7").header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.2.0.9")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.days.length()").value(7))
                .andExpect(jsonPath("$.days[6].date").value(today))
                .andExpect(jsonPath("$.days[6].uploads").value(2))
                .andExpect(jsonPath("$.days[6].uploadedBytes").value(3000))
                .andExpect(jsonPath("$.days[6].downloads").value(1))
                .andExpect(jsonPath("$.days[6].reports").value(1))
                .andExpect(jsonPath("$.days[6].rateLimited").value(1))
                .andExpect(jsonPath("$.days[0].uploads").value(0))
                .andExpect(jsonPath("$.activeShares").value(2))
                .andExpect(jsonPath("$.openReports").value(1));

        // what is stored: plain numbers per day, nothing else
        assertThat(redis.keys("stats:*")).containsExactly("stats:day:" + today);
        assertThat(redis.<String, String>opsForHash().keys("stats:day:" + today))
                .allMatch(field -> field.matches("[A-Z_]+"));
        assertThat(redis.getExpire("stats:day:" + today)).isGreaterThan(300L * 24 * 3600);
    }

    @Test
    void countsInstalls_anonymously_andLimitsThemPerIp() throws Exception {
        for (int i = 0; i < 5; i++) {
            mvc.perform(post("/api/v1/events").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"type\":\"INSTALLED\"}").with(ip("10.2.2.1"))).andExpect(status().isNoContent());
        }
        // a 6th from the same IP in the hour cannot inflate the count
        mvc.perform(post("/api/v1/events").contentType(MediaType.APPLICATION_JSON)
                .content("{\"type\":\"INSTALLED\"}").with(ip("10.2.2.1"))).andExpect(status().isTooManyRequests());
        mvc.perform(post("/api/v1/events").contentType(MediaType.APPLICATION_JSON)
                .content("{\"type\":\"SOMETHING\"}").with(ip("10.2.2.2"))).andExpect(status().isBadRequest());

        mvc.perform(get("/api/v1/admin/stats").param("days", "1").header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.2.2.9")))
                .andExpect(jsonPath("$.days[0].installs").value(5));
        // only the number is kept: nothing about who installed
        assertThat(redis.keys("audit:*")).isEmpty();
    }

    @Test
    void needsTheAdminToken_andClampsTheRange() throws Exception {
        mvc.perform(get("/api/v1/admin/stats").with(ip("10.2.1.1"))).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/admin/stats").param("days", "1000").header("X-Admin-Token", ADMIN_TOKEN).with(ip("10.2.1.1")))
                .andExpect(jsonPath("$.days.length()").value(AdminStatsController.MAX_DAYS));
    }

    private String share(String ip, int downloads) throws Exception {
        String body = mvc.perform(post("/api/v1/shares").contentType(MediaType.APPLICATION_JSON).content("""
                {"size":1500,"downloads":DOWNLOADS,"protected":false,"encMeta":"bWV0YQ==","fileKey":"a2V5"}"""
                // replace, not formatted(): %d would print Arabic digits on a machine with an Arabic locale
                .replace("DOWNLOADS", Integer.toString(downloads)))
                .with(ip(ip))).andReturn().getResponse().getContentAsString();
        String code = JsonPath.read(body, "$.code");
        mvc.perform(post("/api/v1/shares/{code}/complete", code).with(ip(ip))).andExpect(status().isOk());
        return code;
    }

    private static RequestPostProcessor ip(String address) {
        return request -> {
            request.setRemoteAddr(address);
            return request;
        };
    }
}
