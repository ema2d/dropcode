package com.dropcode.backend.audit;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class UserAgentsTest {

    @Test
    void namesCommonBrowsersAndDevices() {
        assertThat(UserAgents.describe("Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"))
                .isEqualTo("Chrome · Android · mobile");
        assertThat(UserAgents.describe("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15"))
                .isEqualTo("Safari · macOS · desktop");
        assertThat(UserAgents.describe("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0"))
                .isEqualTo("Edge · Windows · desktop");
        assertThat(UserAgents.describe("Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0"))
                .isEqualTo("Firefox · Linux · desktop");
        assertThat(UserAgents.describe("curl/8.7.1")).isEqualTo("curl · Other · desktop");
        assertThat(UserAgents.describe(" ")).isNull();
        assertThat(UserAgents.describe(null)).isNull();
    }
}
