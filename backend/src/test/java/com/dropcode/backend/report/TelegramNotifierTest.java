package com.dropcode.backend.report;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.dropcode.backend.report.ReportDtos.ReportReason;
import com.sun.net.httpserver.HttpServer;

/** Talks to a tiny local HTTP server standing in for api.telegram.org. */
class TelegramNotifierTest {

    private HttpServer server;
    private final BlockingQueue<String[]> received = new ArrayBlockingQueue<>(10);
    private volatile int status = 200;

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            received.add(new String[] {exchange.getRequestURI().getPath(), body});
            byte[] reply = "{\"ok\":true}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, reply.length);
            exchange.getResponseBody().write(reply);
            exchange.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private TelegramNotifier notifier(String token, String chat) {
        return notifier(token, chat, "prod");
    }

    private TelegramNotifier notifier(String token, String chat, String profiles) {
        return new TelegramNotifier(token, chat, "http://127.0.0.1:" + server.getAddress().getPort(), profiles);
    }

    @Test
    void sendsThePlainTextMessageToTheBotsChat() throws Exception {
        TelegramNotifier telegram = notifier("123:abc", "42");
        assertThat(telegram.enabled()).isTrue();

        telegram.newReport("ABC23", ReportReason.MALWARE, "fake invoice", "x.com/someone");

        String[] request = received.poll(5, TimeUnit.SECONDS);
        assertThat(request).isNotNull();
        assertThat(request[0]).isEqualTo("/bot123:abc/sendMessage");
        assertThat(request[1]).contains("\"chat_id\":\"42\"", "ABC23", "فيروس أو برنامج ضار", "fake invoice", "x.com/someone")
                .doesNotContain("parse_mode");
    }

    @Test
    void alertsFromALocalServer_areMarkedAsATest() throws Exception {
        notifier("123:abc", "42", "").newReport("ABC23", ReportReason.OTHER, null, null);
        assertThat(received.poll(5, TimeUnit.SECONDS)[1]).contains("🧪");

        notifier("123:abc", "42", "prod").newReport("ABC23", ReportReason.OTHER, null, null);
        assertThat(received.poll(5, TimeUnit.SECONDS)[1]).doesNotContain("🧪");
    }

    @Test
    void message_leavesOutEmptyFields() {
        assertThat(TelegramNotifier.message("ABC23", ReportReason.OTHER, null, " "))
                .contains("الكود: ABC23", "السبب: شي ثاني")
                .doesNotContain("التفاصيل", "التواصل");
    }

    @Test
    void isOffWithoutTokenOrChat_andNeverSends() throws Exception {
        TelegramNotifier telegram = notifier("", "42");
        assertThat(telegram.enabled()).isFalse();
        assertThat(notifier("123:abc", " ").enabled()).isFalse();
        telegram.newReport("ABC23", ReportReason.SCAM, null, null);
        assertThat(received.poll(300, TimeUnit.MILLISECONDS)).isNull();
    }

    @Test
    void aTelegramError_isSwallowed() {
        status = 500;
        assertThat(notifier("123:abc", "42").send("hi")).isFalse();
        server.stop(0);
        assertThat(notifier("123:abc", "42").send("hi")).isFalse();
    }
}
