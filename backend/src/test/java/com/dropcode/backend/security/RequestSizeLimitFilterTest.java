package com.dropcode.backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import jakarta.servlet.http.HttpServletRequest;

class RequestSizeLimitFilterTest {

    /** A chunked request: no Content-Length, so only the counting stream can stop it. */
    private static MockHttpServletRequest chunked(int bytes) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/reports") {
            @Override
            public long getContentLengthLong() {
                return -1;
            }
        };
        request.setContent(new byte[bytes]);
        return request;
    }

    @Test
    void cutsOffABodyWithoutLengthOnceItIsTooBig() throws Exception {
        AtomicReference<HttpServletRequest> seen = new AtomicReference<>();
        new RequestSizeLimitFilter().doFilter(chunked(RequestSizeLimitFilter.MAX_BODY_BYTES + 10),
                new MockHttpServletResponse(), (req, res) -> seen.set((HttpServletRequest) req));

        assertThatThrownBy(() -> seen.get().getInputStream().readAllBytes())
                .isInstanceOf(IOException.class)
                .hasMessageContaining("larger than");
    }

    @Test
    void letsASmallBodyWithoutLengthThrough() throws Exception {
        AtomicReference<HttpServletRequest> seen = new AtomicReference<>();
        new RequestSizeLimitFilter().doFilter(chunked(1000), new MockHttpServletResponse(),
                (req, res) -> seen.set((HttpServletRequest) req));

        assertThat(seen.get().getInputStream().readAllBytes()).hasSize(1000);
        assertThat(seen.get().getInputStream()).isSameAs(seen.get().getInputStream());
    }
}
