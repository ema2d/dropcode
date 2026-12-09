package com.dropcode.backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import org.junit.jupiter.api.Test;
import org.springframework.web.ErrorResponseException;

class AdminAuthTest {

    private final AbuseGuard guard = mock(AbuseGuard.class);

    @Test
    void withoutAToken_adminIsOff() {
        AdminAuth auth = new AdminAuth("  ", guard);
        assertThat(auth.enabled()).isFalse();
        assertThatThrownBy(() -> auth.require("  ", "1.2.3.4")).isInstanceOf(ErrorResponseException.class);
        assertThatThrownBy(() -> auth.require(null, "1.2.3.4")).isInstanceOf(ErrorResponseException.class);
    }

    @Test
    void acceptsOnlyTheExactToken_andCountsOnlyFailures() {
        AdminAuth auth = new AdminAuth("s3cret-admin-token", guard);
        assertThat(auth.enabled()).isTrue();
        assertThatCode(() -> auth.require("s3cret-admin-token", "1.2.3.4")).doesNotThrowAnyException();
        verify(guard, never()).recordAdminFailure(anyString());

        assertThatThrownBy(() -> auth.require("s3cret-admin-token ", "1.2.3.4")).isInstanceOf(ErrorResponseException.class);
        verify(guard).recordAdminFailure("1.2.3.4");
        assertThat(auth.matches(null)).isFalse();
        assertThat(auth.matches("x".repeat(600))).isFalse();
    }
}
