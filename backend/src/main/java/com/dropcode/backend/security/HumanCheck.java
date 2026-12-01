package com.dropcode.backend.security;

/**
 * "Did this request prove it comes from a human?" — a Turnstile token checked at most once per request.
 * Turnstile tokens are single-use, so when two checks need it in one request (too many unknown codes
 * from this IP <em>and</em> too many wrong passwords on this file) the second check reuses the answer.
 */
@FunctionalInterface
public interface HumanCheck {

    boolean passed();

    static HumanCheck of(TurnstileVerifier verifier, String token, String clientIp) {
        return new HumanCheck() {
            private Boolean result;

            @Override
            public boolean passed() {
                if (result == null) {
                    result = verifier.verify(token, clientIp);
                }
                return result;
            }
        };
    }
}
