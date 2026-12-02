package com.dropcode.backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.web.ErrorResponseException;

class AdminAuthTest {

    @Test
    void withoutAToken_adminIsOff() {
        AdminAuth auth = new AdminAuth("  ");
        assertThat(auth.enabled()).isFalse();
        assertThatThrownBy(() -> auth.require("  ")).isInstanceOf(ErrorResponseException.class);
        assertThatThrownBy(() -> auth.require(null)).isInstanceOf(ErrorResponseException.class);
    }

    @Test
    void acceptsOnlyTheExactToken() {
        AdminAuth auth = new AdminAuth("s3cret-admin-token");
        assertThat(auth.enabled()).isTrue();
        assertThatCode(() -> auth.require("s3cret-admin-token")).doesNotThrowAnyException();
        assertThatThrownBy(() -> auth.require("s3cret-admin-token ")).isInstanceOf(ErrorResponseException.class);
        assertThatThrownBy(() -> auth.require(null)).isInstanceOf(ErrorResponseException.class);
        assertThatThrownBy(() -> auth.require("x".repeat(600))).isInstanceOf(ErrorResponseException.class);
    }
}
