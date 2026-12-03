package com.dropcode.backend.security;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import com.dropcode.backend.TestcontainersConfiguration;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfiguration.class)
class RequestSizeLimitTest {

    @Autowired
    private MockMvc mvc;

    @Test
    void refusesBodiesOverTheLimit_beforeReadingThem() throws Exception {
        String big = "{\"code\":\"ABC23\",\"reason\":\"OTHER\",\"junk\":\"" + "A".repeat(RequestSizeLimitFilter.MAX_BODY_BYTES) + "\"}";
        mvc.perform(post("/api/v1/reports").contentType(MediaType.APPLICATION_JSON).content(big))
                .andExpect(status().isContentTooLarge());
    }

    @Test
    void normalRequestsStillWork() throws Exception {
        mvc.perform(post("/api/v1/reports").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"ABC23\",\"reason\":\"OTHER\",\"details\":\"" + "تفاصيل ".repeat(140) + "\"}"))
                .andExpect(status().isAccepted());
    }
}
