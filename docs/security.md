# Security

How Dropcode protects files and the service, and how it was tested. Last full review: 2026-12-03.

## Design

- **Files never pass through the API.** The browser encrypts the file (AES-256-GCM) and uploads it straight to R2 with a presigned URL whose size is signed; the API only handles codes, counters and permissions.
- **Password-protected files are end-to-end encrypted.** The key is derived in the browser (PBKDF2-SHA256, 600k iterations) and never sent. The server stores only an Argon2id hash of a separate auth token, and never returns the encrypted file name for protected shares (it would allow offline password guessing).
- **Files without a password** keep their key on the server so the code alone opens them; the UI and the privacy page say so.
- **Nothing lives long:** shares expire after the last download or at most 7 days; a cleanup job deletes the objects; an R2 lifecycle rule deletes anything older than 8 days.

## Protections

| Threat | Protection |
|---|---|
| Guessing codes | 28.6M codes; per-IP limits (10/min, 50/h); Turnstile after 3 unknown codes; one generic 404 for unknown, expired, used-up and pending codes |
| Guessing a file's password | 5 wrong passwords per IP per 15 min; after 100 wrong passwords on one file (all IPs), every download needs Turnstile. Never a lockout, so one person typing it wrong cannot block the others |
| Upload spam | 10 uploads per IP per hour, of which at most 3 over 50 MB; 500 MB per file; files over 50 MB live at most 24 hours and over 150 MB at most 3 hours; the size of the file (or of every part) is signed into its upload URL |
| Unfinished large uploads | The upload id is kept in Redis (`mpu:*`); the cleanup job aborts the upload when its window ends, and an R2 lifecycle rule aborts anything unfinished after 1 day |
| Huge requests (memory exhaustion) | Request bodies over 32 KB are refused before they are read (`RequestSizeLimitFilter`), chunked bodies are cut off at the same size |
| Faked client IP | `CF-Connecting-IP` is used only with `TRUST_CLOUDFLARE_HEADER=true` and must be a valid IP. `OriginSecretFilter` refuses every request without the secret `X-Origin-Verify` header that only Cloudflare adds (Transform Rule), so nobody can reach Railway's edge directly and fake it (found after the first deploy: Railway answers for the custom domain when contacted directly). `X-Forwarded-For` is ignored |
| XSS / data exfiltration | React escaping, no `innerHTML`; strict CSP generated at build time: scripts only from self and Turnstile, connections only to the API, R2 and Turnstile, `object-src 'none'`, `frame-ancestors 'none'` |
| A malicious file opening as a page | Downloads are always `application/octet-stream`: the browser saves them (`saveBlob`) and R2 serves them with `response-content-type=application/octet-stream` and `attachment` |
| Cross-site requests | CORS allows only the frontend origin; no cookies, so no CSRF |
| Owner and admin tokens | Random 256-bit tokens; only SHA-256 hashes stored; constant-time comparison; wrong token = the same 404 as "not found". Admin: only wrong tokens are rate limited (10 per 15 min per IP) |
| Information leaks | ProblemDetail errors with a stable code and request id, no stack traces; actuator exposes only `health` without details; `/v3/api-docs` off in production; access log masks share codes and records no IPs |
| Unsafe production settings | `ProductionConfigCheck` refuses to start with the Turnstile test secret, localhost/`*` CORS, `TRUST_CLOUDFLARE_HEADER=false`, a missing/short `ORIGIN_SECRET` or a short admin token |
| Clickjacking, sniffing, downgrade | `frame-ancestors 'none'` / `X-Frame-Options: DENY`, `nosniff`, HSTS, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin` |
| Secrets in the repo | `.env` ignored by git; `git status` checked before every commit; tracked files scanned for R2 keys, bot tokens and chat ids |
| Vulnerable dependencies | Dependabot (monthly + security updates); `npm audit` for shipped code: 0 |
| File log (accountability) | Every upload, download, wrong password, delete and report is recorded with time, IP, country and device (`audit:events`), never the file or its name; visible only in the local admin dashboard and its CSV export (cells starting with = + - @ are defused for Excel). Kept without a fixed period by the owner's decision; disclosed in the privacy policy |
| Admin dashboard exposure | Runs only on the owner's computer (`npm run admin`), never built or deployed; verified the public build contains none of its code |

## Review of 2026-12-03

Automated: 114 backend tests (JaCoCo gate passed), 48 frontend unit tests, 24 Playwright E2E tests, production build.

Live checks against a running server: CORS from a foreign origin (403), actuator/env/heapdump/beans, `.env`, `.git`, path traversal (403/400), TRACE/PUT/PATCH (405), malformed JSON (400, no stack trace), very long codes (404), request-id header injection (replaced), spoofed IP headers (ignored), code guessing (Turnstile after 2 misses, then 429), upload flood (429 after 10), wrong owner token (404), HTML in a report (stored as text). The production CSP was served locally and the site was used end to end (upload, download, My files, legal and report pages) in Chromium with zero console errors.

Fixed during the review:
1. Request bodies had no size limit (a 5 MB body was accepted): now 413 above 32 KB.
2. Downloads used the uploader's file type (a `text/html` file could render as a page in some browsers): now always a plain download, from both the browser and R2.
3. The CSP allowed connections to any `https:` host: now only the API, R2 and Turnstile.
4. The CSP blocked fonts that Vite inlines as `data:` URLs: `font-src 'self' data:`.
5. `CF-Connecting-IP` accepted any text: now only valid IP addresses.
6. `cross-spawn` (critical, build tool only, Windows only): updated.

Known and accepted:
- The 4 moderate `npm audit` findings in `glob`/`minimatch` inside the PWA build tool were fixed on 2026-12-09 with an npm `overrides` entry (`workbox-build` → `glob` ^14.0.9, which brings `minimatch` 11.0.8+); `npm audit` now reports 0 for all dependencies. Remove the override once `vite-plugin-pwa` ships a fixed `workbox-build`.
- Uploads need Turnstile only after suspicious activity, not on every upload (owner's decision, 2026-12-03): normal users never see a challenge; a bot is held to 10 uploads per IP per hour.
- Files without a password are not end-to-end encrypted (by design, stated in the UI and privacy page).
- The Android "Share to Dropcode" target accepts a file from any page that posts to it; the file is only pre-selected, nothing is uploaded until the user presses Share.

No review can promise "no vulnerabilities". What it can promise: the known classes of attack were tested, the findings were fixed, and the remaining risks are written down.
