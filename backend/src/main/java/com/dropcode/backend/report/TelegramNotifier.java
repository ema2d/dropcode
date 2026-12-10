package com.dropcode.backend.report;

import java.time.Duration;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import com.dropcode.backend.report.ReportDtos.ReportReason;

/**
 * Sends a Telegram message to the admin for every new report, so nobody has to keep checking.
 * Off unless {@code TELEGRAM_BOT_TOKEN} and {@code TELEGRAM_CHAT_ID} are set. Runs in the background
 * and never fails the report: the report is already stored, the message is only a heads-up.
 */
@Component
class TelegramNotifier {

    private static final Logger log = LoggerFactory.getLogger(TelegramNotifier.class);

    private static final Map<ReportReason, String> REASONS = Map.of(
            ReportReason.ILLEGAL, "محتوى مخالف للأنظمة",
            ReportReason.MALWARE, "فيروس أو برنامج ضار",
            ReportReason.SCAM, "احتيال أو سرقة بيانات",
            ReportReason.COPYRIGHT, "ينتهك حقوق غيره",
            ReportReason.OTHER, "شي ثاني");

    private final String botToken;
    private final String chatId;
    private final String apiUrl;
    private final boolean production;
    private final RestClient rest;

    /** Marks alerts that come from a server on the owner's Mac, so they are never mistaken for real reports. */
    static final String LOCAL_PREFIX = "🧪 تجربة من جهازك، مو من الموقع\n\n";

    TelegramNotifier(@Value("${dropcode.telegram.bot-token:}") String botToken,
            @Value("${dropcode.telegram.chat-id:}") String chatId,
            @Value("${dropcode.telegram.api-url:https://api.telegram.org}") String apiUrl,
            @Value("${spring.profiles.active:}") String profiles) {
        this.botToken = botToken;
        this.chatId = chatId;
        this.apiUrl = apiUrl;
        this.production = java.util.Arrays.asList(profiles.split("\\s*,\\s*")).contains("prod");
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(3));
        factory.setReadTimeout(Duration.ofSeconds(5));
        this.rest = RestClient.builder().requestFactory(factory).build();
    }

    String apiUrl() {
        return apiUrl;
    }

    boolean enabled() {
        return !botToken.isBlank() && !chatId.isBlank();
    }

    /** Fire and forget on a virtual thread, so the reporter never waits for Telegram. */
    void newReport(String code, ReportReason reason, String details, String contact) {
        if (!enabled()) {
            return;
        }
        String text = (production ? "" : LOCAL_PREFIX) + message(code, reason, details, contact);
        Thread.ofVirtual().name("telegram-alert").start(() -> send(text));
    }

    /** Plain text (no parse mode), so nothing a reporter types can change the formatting. */
    static String message(String code, ReportReason reason, String details, String contact) {
        StringBuilder text = new StringBuilder()
                .append("🚩 بلاغ جديد في Dropcode\n\n")
                .append("الكود: ").append(code).append('\n')
                .append("السبب: ").append(REASONS.get(reason)).append('\n');
        if (details != null && !details.isBlank()) {
            text.append("التفاصيل: ").append(details).append('\n');
        }
        if (contact != null && !contact.isBlank()) {
            text.append("التواصل: ").append(contact).append('\n');
        }
        return text.append("\nافتح لوحة الأدمن عشان تراجعه.").toString();
    }

    /** @return true if Telegram accepted the message */
    boolean send(String text) {
        try {
            rest.post()
                    .uri(apiUrl + "/bot{token}/sendMessage", botToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("chat_id", chatId, "text", text, "disable_web_page_preview", true))
                    .retrieve()
                    .toBodilessEntity();
            return true;
        } catch (RuntimeException e) {
            // Never log the URL: it contains the bot token
            log.warn("Telegram alert failed ({})", e.getClass().getSimpleName());
            return false;
        }
    }
}
