package com.dropcode.backend.report;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

import com.dropcode.backend.TestcontainersConfiguration;

/**
 * spring.config.import loads backend/.env, which on the owner's Mac holds the real bot token. The test
 * profile must switch Telegram off, or every test that files a report messages the owner's phone.
 */
@SpringBootTest
@ActiveProfiles("test")
@Import(TestcontainersConfiguration.class)
class TestsNeverMessageTelegramTest {

    @Autowired
    private TelegramNotifier telegram;

    @Test
    void telegramIsOffAndPointsNowhereInTests() {
        assertThat(telegram.enabled()).isFalse();
        assertThat(telegram.apiUrl()).startsWith("http://127.0.0.1");
    }
}
