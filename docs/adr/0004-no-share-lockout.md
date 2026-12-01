# 4. Wrong passwords never lock a share

**Status:** accepted

## Context
The original plan was to lock and delete a share after 5 wrong passwords. But one share is often sent to several people: one of them mistyping the password, or anyone who learns the code, could destroy it for everyone else.

## Decision
Wrong passwords are limited **per client IP** (10 per 15 minutes, fixed window from the first wrong attempt). Over the limit, every download of a protected share from that IP gets `429 RATE_LIMITED` with `Retry-After`, even with the right password, until the window ends. The share itself is never locked. Guessing is also slowed by per-IP lookup limits and Turnstile after repeated unknown codes. The `authToken` comes from a 600k-iteration PBKDF2, so offline guessing isn't possible without the server.

The limit started at 5 and was raised to 10: many people reach the internet through one shared IP (mobile carriers' CGNAT, office networks), and the block covers every protected share from that IP. 10 is still about 960 guesses a day per IP. 100 was considered and rejected, because it allows about 9,600 a day, enough to break weak passwords.

## Consequences
- No denial of service against legitimate recipients.
- An attacker with many IPs gets more guesses; strong passwords and short expiries limit the risk.
