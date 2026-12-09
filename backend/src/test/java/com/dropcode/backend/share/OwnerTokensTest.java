package com.dropcode.backend.share;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.Set;

import org.junit.jupiter.api.Test;

class OwnerTokensTest {

    @Test
    void tokensAreLongRandomAndUrlSafe() {
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 1000; i++) {
            String token = OwnerTokens.newToken();
            assertThat(token).hasSize(43).matches("[A-Za-z0-9_-]+");
            assertThat(seen.add(token)).isTrue();
        }
    }

    @Test
    void onlyTheRightTokenMatchesItsHash() {
        String token = OwnerTokens.newToken();
        String hash = OwnerTokens.hash(token);

        assertThat(hash).isNotEqualTo(token);
        assertThat(OwnerTokens.matches(token, hash)).isTrue();
        assertThat(OwnerTokens.matches(OwnerTokens.newToken(), hash)).isFalse();
        assertThat(OwnerTokens.matches(null, hash)).isFalse();
        assertThat(OwnerTokens.matches("", hash)).isFalse();
        assertThat(OwnerTokens.matches(token, null)).isFalse();
        assertThat(OwnerTokens.matches("x".repeat(500), hash)).isFalse();
    }
}
