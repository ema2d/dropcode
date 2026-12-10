# Dropcode — project context for Claude

Secure cross-device file sharing with a 5-character code. Upload on one device, enter the code on another, download.
Owner: Emad (GitHub `ema2d`, repo `ema2d/dropcode`). This is a learning + portfolio (CV) project.

## How to work with me (read first)

- **Reply in Arabic** (Saudi-friendly, clear). Code, commands, file names stay in English.
- For every step, explain **why** in **both Arabic and English** (short: "عربي:" line + "English:" line). I am learning.
- For every operation, state **where** it happens: Terminal / VS Code / browser (which site) / GitHub / Cloudflare dashboard / Railway.
- One step at a time; wait for me to confirm or paste an error before moving on.
- Never write `<placeholder>` in commands I will copy (zsh treats `<` as input redirection — this already broke a `git clone`). Use real values or say "replace X".
- Teach good habits: feature branch per feature → PR → green CI → merge. Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).
- Before every commit: `git status` and confirm `.env` is NOT listed.

## My environment

- macOS (Apple Silicon, arm64), zsh, **VS Code** (Java Extension Pack, Spring Boot Extension Pack, Gradle for Java, Docker).
- Java **25** (Temurin via `brew install --cask temurin@25`); Java 21 is also installed. Gradle toolchain = 25.
- Docker Desktop (must be running before `docker compose up -d`).
- Project path: `.../shareing/dropcode` (this repo root).

## Stack (decided)

| Layer | Choice |
|---|---|
| Backend | Java 25, Spring Boot 4.x (latest stable), Gradle Kotlin DSL, Jar packaging, YAML config |
| Metadata | Redis (TTL + atomic Lua counters) — Docker locally, Railway Redis in prod |
| File storage | Cloudflare R2 via AWS SDK for Java v2 (BOM 2.47.x), presigned URLs |
| Frontend (later) | React + Vite + TypeScript + Tailwind, PWA, Arabic (RTL) + English |
| Bot protection | Cloudflare Turnstile |
| Rate limiting | Bucket4j + Redis |
| Hosting | **Railway** (backend + Redis, Hobby plan, Serverless OFF, 512MB limit, `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75`), Cloudflare Pages (frontend), R2 (files) |
| CI | GitHub Actions (`.github/workflows/ci.yml`, Java 25, `./gradlew build`) |

Core principle: **files never pass through Spring Boot.** Browser uploads/downloads directly to/from R2 with short-lived presigned URLs; the API only handles codes, permissions, counters.

## Repo layout (actual)

```
dropcode/
├── .gitignore            # root: .env, .env.*, !.env.example, .DS_Store, .vscode/*, node_modules/, dist/
├── docker-compose.yml    # redis:7-alpine on 6379
├── .github/workflows/ci.yml
├── frontend/             # empty for now
└── backend/
    ├── .gitignore        # Gradle/Java (from start.spring.io)
    ├── .env              # local secrets, NOT committed
    ├── .env.example      # committed, names only
    ├── build.gradle.kts
    └── src/
        ├── main/java/com/dropcode/backend/
        │   ├── BackendApplication.java   # @SpringBootApplication @ConfigurationPropertiesScan
        │   ├── share/CodeGenerator.java
        │   └── storage/
        │       ├── StorageProperties.java   # record, prefix "storage", @Validated @NotBlank, endpoint()
        │       ├── StorageConfig.java       # S3Client + S3Presigner beans (region "auto", pathStyle true, chunkedEncoding false on client)
        │       ├── StorageService.java      # interface
        │       ├── PresignedUpload.java     # record(URI url, Map<String,String> headers)
        │       └── R2StorageService.java    # package-private @Service
        ├── main/resources/application.yaml
        └── test/java/com/dropcode/backend/
            ├── BackendApplicationTests.java
            └── share/CodeGeneratorTest.java
```

Base package is `com.dropcode.backend` (not `com.dropcode`).

`application.yaml` (note: .yaml, not .yml) contains: `spring.config.import: optional:file:.env[.properties]`, Redis host/port from env with defaults, `spring.threads.virtual.enabled: true`, actuator exposing only `health` (`show-details: never`), and:

```yaml
storage:
  account-id: ${R2_ACCOUNT_ID}
  access-key-id: ${R2_ACCESS_KEY_ID}
  secret-access-key: ${R2_SECRET_ACCESS_KEY}
  bucket: ${R2_BUCKET}
```

`.env` keys: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=dropcode-dev`. The R2 token is scoped to bucket `dropcode-dev`, Object Read & Write.

## Progress

Done and merged to `main`:
1. Project setup (Spring Boot, Docker Redis, health check UP, CI green).
2. `CodeGenerator` + tests: alphabet `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (31 chars, no 0/O/1/I/L), length 5 (~28.6M codes), `SecureRandom`, `normalize()` = trim + `toUpperCase(Locale.ROOT)`, `isValid()` regex.

3. Storage (PR #2): `StorageProperties`, `StorageConfig`, `R2StorageService` (presigned PUT with signed Content-Length, presigned GET, HeadObject, delete). Tests: `R2StorageServiceTest` (offline), `R2StorageServiceIT` (real R2, skipped unless `R2_ACCESS_KEY_ID` is set; run with `set -a && source .env && set +a && ./gradlew test --tests '*R2StorageServiceIT'` from `backend/`), `application-test.yml` test profile with dummy `storage.*` values.

4. ShareRepository (PR #3): `Share` Hash `share:{code}`, Lua `share-create.lua` (create only if code free + TTL + `expiry:index`) and `share-mark-ready.lua`. Testcontainers tests (`redis:7-alpine`).

5. Download counter (PR #4): `share-consume-download.lua` (READY + `remaining > 0` + decrement atomically; last download deletes the key and re-schedules the R2 object in `expiry:index` after a grace that grows with the file size (`ShareService.deleteGrace`: 1 min per 2 MB, min 2 min, max 1 h; was a fixed 2 min, which a slow 100 MB download could outlive)). 100-parallel test.
6. Share API (PR #5): `ShareService` + `ShareController` under `/api/v1/shares`, `ShareDtos`, `ShareErrors` (ProblemDetail via `ErrorResponseException`), `ShareExpiry`, `ShareConfig` (`Clock`, Argon2id `PasswordEncoder` from spring-security-crypto + bcprov). `Share` gained `fileKey` (unprotected only) and `lifetime` (chosen expiry, applied on complete). Deviation from plan: `GET /shares/{code}` returns `salt` (the downloader needs it to derive authToken before calling download). `failedAttempts` counts wrong passwords on the file from all IPs (`share-record-failure.lua`, never recreates an expired key); at `dropcode.abuse.share-failures-before-captcha` (100) every download of that file needs Turnstile (`HumanCheck`: token verified at most once per request, shared with the per-IP captcha). Never a lockout (Emad's decision).
7. Cleanup job: `ExpiredObjectCleaner` (`@Scheduled` every 5 min, `SchedulingConfig` off in tests via `dropcode.scheduling.enabled=false`) deletes due R2 objects from `expiry:index` (`expiry-index-remove.lua` removes only if still due).
8. Security (`security/`): `AbuseGuard` + `RateLimiter` (own Redis Lua fixed-window counters instead of Bucket4j — simpler, same Lua approach as the rest), `AbuseProperties` (`dropcode.abuse.*`), Turnstile (`X-Turnstile-Token` header, `CloudflareTurnstileVerifier`, default = Cloudflare test secret, logs a warning), `ClientIpResolver` (`CF-Connecting-IP` only if `TRUST_CLOUDFLARE_HEADER=true`), `SecurityConfig` (stateless, CSRF off, CORS from `CORS_ALLOWED_ORIGINS`, CSP/HSTS/nosniff, deny everything outside `/api/v1/**`, health, `/v3/api-docs`). Errors carry a stable `code` (`common/Problems`): SHARE_NOT_FOUND, INVALID_REQUEST, WRONG_PASSWORD, UPLOAD_NOT_FINISHED, TRY_AGAIN, RATE_LIMITED (+`retryAfterSeconds`), CAPTCHA_REQUIRED.
9. `backend/Dockerfile` (multi-stage, layered jar, non-root, MaxRAMPercentage=75) — smoke-tested locally with `-m 512m` (~300 MB used). `.github/dependabot.yml`.
10. Frontend (`frontend/`): Vite 8 + React 19 + TS 5.9 + Tailwind 4. `lib/crypto.ts` (Web Crypto, PBKDF2 600k → AES key + authToken), `lib/api.ts` (types generated from OpenAPI: `npm run gen:api` with backend on :8080), `components/` (UploadPage, DownloadPage with auto-lookup on deep link, CodeInput, Turnstile + `useCaptcha` retry, QrCode), i18n ar/en (`i18n/`), PWA with own `src/sw.ts` (Android share target). `.npmrc` `legacy-peer-deps=true` (npm 11.0 arborist crash). jsdom pinned to 26 (31 needs Node ≥22.22/24; Emad has Node 23.6). Tested end to end in the browser against real R2 (dev bucket CORS allows `http://localhost:5173`). CI job `frontend` (Node 24). README, `docs/adr/0001-0004`, `docs/deploy.md`.

11. Quality: JaCoCo (`./gradlew check` fails below 85% lines / 70% branches; currently ~93% / 74%), Playwright E2E (`frontend/e2e`, `npm run test:e2e`): real built app in Chromium (desktop + Pixel 7) with API/R2/Turnstile faked in memory (`e2e/fake-backend.ts`, `serviceWorkers: 'block'`). CI jobs: backend, frontend, e2e.

12. Dependency policy (`docs/dependencies.md`): Dependabot monthly, minor/patch grouped, majors one PR each and **never auto-merged** (review + test, then merge), security updates enabled in repo settings. Ignored majors: `typescript` 7 (openapi-typescript needs 5), `jsdom` 27+ (Node 23 locally). Merged after individual review + CI on current main: AWS SDK BOM 2.59.9 (also real-R2 IT locally), actions/checkout v7, actions/setup-java v6, gradle/actions v6, actions/setup-node v7. Closed: typescript 7 (#13), jsdom 31 (#14). GitHub API without auth = 60 req/h: check PR state with `git fetch origin pull/N/head` + the browser instead of polling the API.

13. Observability (`observability/`): `RequestIdFilter` (X-Request-Id from a valid header or a new UUID → MDC `requestId`, response header, CORS-exposed; one access-log line per request on logger `dropcode.access` with share codes masked as `*****`, no IPs, health skipped), `ApiExceptionHandler` (extends `ResponseEntityExceptionHandler`: known errors keep status, every ProblemDetail gets `requestId`; anything unexpected → 500 `INTERNAL_ERROR`, stack trace only in the log). Local logs show `[requestId]`; `application-prod.yaml` (Railway `SPRING_PROFILES_ACTIVE=prod`) switches to JSON (ECS). Frontend shows "Ref: xxxxxxxx" on unexpected errors. Note: Claude's shell has Java 21 as default `java`; use `/Library/Java/JavaVirtualMachines/temurin-25.jdk/Contents/Home/bin/java` to run the jar.

14. Visual identity (Emad picked option 2 with a calmer orange; options PDF in `docs/design/`): warm paper `#F2EDE4`, card `#FBF8F2`, ink `#17140F`, muted `#5F574C`, terracotta accent `#E2703A` (logo, drop arrow, last code cell, success only; never text on paper), field borders `#8F8474` (3:1). Calm, not game-like: thin 1px lines, soft radii, no offset shadows, motion only on interaction (ticket "prints", code cells stamp in, check draws, wrong code shakes), all off under reduced motion. Fonts self-hosted via @fontsource (IBM Plex Sans Arabic 400/500/700 + Plex Mono; import the package `400.css` files, the subset files lack unicode-range). Responsive: phone = tool only; tablet (md) = headline + tool; laptop (lg) = two columns (`Intro` headline + tool); xl adds the four reasons (`WhyList`). Components: `ShareTicket`, `AboutSheet` (ⓘ "Why Dropcode": value, not how-to: any device/no app, code instead of your number, private, leaves no trace), `illustrations.tsx`, `ui.tsx` (PrimaryButton with progress, Alert). Checked at 320/390/768/1024/1280/1440/1920 in ar + en: no horizontal overflow, no needless scroll.

15. Design v3 (branch `feat/design-v3`, built on v1; v2 kept as git tag `design-v2`): home page scrolls. Hero, centred on phone and desktop: Send/Receive switch, then a big ink circle with a moving arrow (`HeroCircle`: lifts for send, lands for receive, ring spreads) and the word under it; the circle opens the file picker / takes drops. Options + Get code only appear after a file is chosen. Result: code in a plain field with copy (`ShareResult`), no ticket look. Receive: the v1 five boxes in a card (`CodeInput`, auto-advancing, paste fills all), no circle. Below the fold (`InfoSections`): Why Dropcode (4 reasons), How it works (3 steps), Contact us (X `@eemaddx`, `X_URL` in `InfoSections.tsx`; also in the footer, header link `#contact`), footer. Receive shows the real file name: `GET /shares/{code}` returns `encMeta` + `fileKey` for unprotected shares only (protected shares never expose encMeta: it would allow offline password guessing).

16. My files (branch `feat/my-files`, built on `feat/design-v3`), step 1 of "accounts", no real accounts: `POST /shares` returns a one-time `ownerToken` (32 random bytes, base64url; Redis stores only its SHA-256 as `ownerHash`, compared in constant time, `OwnerTokens`). Owner endpoints take header `X-Owner-Token`: `GET /shares/{code}/owner` (status, size, expiresAt, downloadsLeft) and `DELETE /shares/{code}` (204; `share-delete-now.lua` deletes the key and puts the R2 object in `expiry:index` now, then the service deletes it right away, cleanup job is the fallback). Wrong/missing token = the same generic 404. Own rate limit `rl:owner` (`dropcode.abuse.owner-requests-per-minute`, 60/min per IP), never counts as bad codes. Frontend: `lib/my-files.ts` (localStorage `dropcode.myFiles.v1`, max 30, expired entries pruned, `useMyFiles` hook), `MyFiles` section (`#my-files`: name, code, live status, copy code/link, two-step "Delete now"), header link with count. The list lives on this device only. Later option: real accounts (email OTP or Clerk).

17. Legal + reports: `/legal/terms`, `/legal/privacy` (text in `frontend/src/legal/content.ts`, ar + en, "last updated" date there), `/report` (`ReportPage`, code prefilled via `?code=` from the receive page link). Simple routing in `lib/route.ts` (page paths can never be a share code); shared `SiteHeader`/`SiteFooter` (`SiteChrome.tsx`), X handle in `lib/contact.ts`. Backend `report/`: `POST /api/v1/reports` (202 for any well-formed code, so it reveals nothing; Redis stream `reports`, max 1000; `rl:report` 5/h per IP; never deletes anything). Admin (`AdminAuth`, header `X-Admin-Token` = `ADMIN_TOKEN`, off when unset, wrong token = 404, `rl:admin` 10/min): `GET /api/v1/admin/reports`, `DELETE /api/v1/admin/reports/{id}`, `DELETE /api/v1/admin/shares/{code}`. Used with curl (see `docs/deploy.md`). Locally: `ADMIN_TOKEN=local-dev-admin-token-not-secret-0123 ./gradlew bootRun`.
18. Production settings: `ProductionConfigCheck` (`@Profile("prod")`) refuses to start with the Turnstile test secret, non-https/localhost/`*` CORS origins, `TRUST_CLOUDFLARE_HEADER=false`, or `ADMIN_TOKEN` < 32 chars. `application-prod.yaml` turns off `/v3/api-docs`. Verified by starting the jar with the prod profile both ways.

19. Admin dashboard + stats + Telegram: `frontend/admin/` is a separate Vite app run only locally (`npm run admin`, `vite.admin.config.ts`, 127.0.0.1:5174, proxy `/api/` → `ADMIN_API_URL` or localhost:8080, strips `Origin` so the API's CORS list stays frontend-only; never built or deployed). Token in sessionStorage. Shows daily stats (tiles + three single-series bar charts with hover and table view) and reports (delete file, two-step; dismiss). Backend `stats/Stats` (Redis hash per day `stats:day:YYYY-MM-DD`, Asia/Riyadh, 400 days, metrics UPLOADS, UPLOADED_BYTES, PROTECTED_UPLOADS, DOWNLOADS, OWNER_DELETES, ADMIN_DELETES, REPORTS, RATE_LIMITED, CAPTCHAS; no codes/IPs) and `GET /api/v1/admin/stats?days=` (max 90, + activeShares via SCAN, openReports). Admin rate limit counts only wrong tokens (`rl:adminfail`, 10 per 15 min per IP); `AdminAuth.require(token, ip)`. `report/TelegramNotifier` (`TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID`, plain text, virtual thread, never fails the report, `rl:alert:h` 20/h global). Tests never message the real bot: `spring.config.import` loads `backend/.env` (real token) in tests too, so `application-test.yml` blanks `dropcode.telegram.*` and points `api-url` at 127.0.0.1:9 (`TestsNeverMessageTelegramTest` guards it; before this, every local `./gradlew check` sent fake reports to Emad's phone). Alerts from a non-prod server start with "🧪 تجربة من جهازك". Gotcha: Java `String.formatted("%d")` prints Arabic digits on Emad's machine (Arabic locale) — don't build JSON with it.

20. Security review (2026-12-03, `docs/security.md`): `RequestSizeLimitFilter` (bodies > 32 KB → 413, chunked cut off), R2 presigned GET forces `application/octet-stream` + `attachment`, `saveBlob` always octet-stream, CSP generated at build time into `dist/_headers` by a Vite plugin from `src/lib/security-headers.ts` (connect-src only `VITE_API_URL`, `*.r2.cloudflarestorage.com`, Turnstile; `font-src 'self' data:` because Vite inlines small fonts; COOP same-origin) — `public/_headers` removed. `ClientIpResolver` accepts only IP characters from `CF-Connecting-IP`. Rate-limit waits shown in minutes (`waitText`). Emad's decision: no Turnstile on every upload, only after suspicious activity (keep the 10 uploads/h per IP limit). Docker Desktop must be running for local Redis (`open -a Docker`, then `docker compose up -d`). The built-in browser pane cannot register service workers (not a site bug; checked in Playwright Chromium).

21. Large files (branch `feat/large-files`, from `feat/my-files`; ADR 0005): max 100 MB encrypted (`ShareDtos.MAX_FILE_SIZE`), over 50 MB (`LARGE_FILE_SIZE`) only `15m`/`1h` (server 400, UI hides 24h/7d + hint) and `rl:create-large:h` 3/h per IP (checked before the normal create limit). New file format `src/lib/chunked.ts` (header = version 2 + 8-byte nonce prefix; AES-GCM per 8 MB chunk, nonce = prefix + index, AAD = [version, isLast]); `transfer.ts`: `uploadEncrypted` (single PUT ≤ 16 MB, else multipart: equal 8 MB parts, 3 in flight, network/5xx retried, 403 not) and `downloadDecrypted` (stream, Blob per chunk). Backend: `StorageService` multipart (start, presign part with signed size, complete = ListParts + Complete so no ETag/CORS needed, abort), `mpu:{objectKey}` → uploadId (2 days) for the cleanup job to abort; multipart pending TTL 60 min, part URLs 45 min. Measured on 99 MB: 74 MB extra memory vs 373 MB one-shot; real R2 round trip byte-identical. R2 dashboard (Emad, not done yet): lifecycle rule "abort incomplete multipart uploads after 1 day" on dev and prod buckets. jsdom's Blob has no `arrayBuffer()`: tests that encrypt use `node:buffer`'s Blob.

22. File log + formal legal pages (on `feat/large-files`): `audit/AuditLog` writes Redis stream `audit:events` (events CREATED, UPLOADED, DOWNLOADED, WRONG_PASSWORD, OWNER_DELETED, ADMIN_DELETED, REPORTED, FILE_REMOVED) with time, shareId (object uuid; codes are reused), code, size, protected, expiry, downloads/remaining, and from the current request: IP, country (`CF-IPCountry`, only when Cloudflare headers are trusted), device (`UserAgents.describe`), raw User-Agent (300 chars). Never the file or its name. Emad's decisions: record uploader and downloader IP, no file name, **keep forever** (`AUDIT_RETENTION_DAYS`, default 0 = keep; daily `XTRIM MINID` when set). Admin: `GET /api/v1/admin/audit?q=` (code, IP or shareId, newest first, scans ≤100k) and `GET /api/v1/admin/audit.csv` (UTF-8 BOM, Excel formula cells defused); dashboard section "سجل الملفات" (`admin/FileLog.tsx`, grouped by share). Legal pages in `legal/content.ts`, formal (فصحى) and short: 4–5 questions each (Terms, Privacy policy, new Security page `/legal/security` with footer link). Emad's rule: say what matters to the user (what we collect, why, sharing, rights); never name providers (Telegram, Railway, Cloudflare) or technical details (algorithms) on public pages: those belong in docs/.

23. Sizing on every screen: `html { font-size: clamp(100%, 55% + 0.6vw, 150%) }` in `index.css` (16px phones/tablets, ~17.6px MacBook 1470, ~20px Full HD, 24px 2K+); the UI is in rem so it all scales. Rule: no px sizes in components (icons, `LogoMark`, `DoneArt`, hero arrow and SVGs use rem). Logo bigger (mark 30px→`md:size-9`, word 1.375rem→`md:1.625rem`), hero circle adds `lg:size-52`, QR rendered at 480px for sharpness. Checked 5 pages × 8 widths (320–2560) × ar/en: no horizontal overflow.

24. Install the app (branch `feat/install-banner`): `InstallBanner` (strip above the header on the home page, centred, larger text, title "ثبّت Dropcode للوصول السريع دائماً"; appears after 2.5 s on every visit with a slide-down animation (grid-rows 0fr→1fr + translate) and slides up on ✕; Chrome/Edge/Android use `beforeinstallprompt` → "Install" button; iPhone/iPad show "Share → Add to Home Screen"; Mac Safari "File → Add to Dock"; Firefox desktop nothing; never inside the installed app (standalone); "Not now" lasts for that visit only (sessionStorage), Emad's choice). Installs counted anonymously: the first time a device opens Dropcode in standalone mode the app sends `POST /api/v1/events {type: INSTALLED}` once (`lib/install.ts countInstallOnce`, localStorage flag) → `Stats.Metric.INSTALLS` daily total (no IP, no log entry; `rl:event:h` 5/h per IP). Admin tile "ثبّتوا التطبيق". App icons: `npm run icons` (`frontend/scripts/make-icons.mjs`, Playwright Chromium) draws `public/icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (full square, mark in the safe zone) and `apple-touch-icon.png` (180, no transparency; iOS ignores SVG) from the LogoMark shape and brand colours. Note: a `vite preview` left running on 4173 makes the E2E tests reuse it (wrong API URL) and fail; stop it first.

25. Upload polish (branch `feat/upload-polish`): downloads is a counter (−/+ and typing, any 1–30; server checks the range, `MIN_DOWNLOADS`/`MAX_DOWNLOADS`), Arabic/Persian digits typed are stored as 0-9 (`lib/text.ts toWesternDigits`). File names everywhere use `FileName` (long base cut with "…", extension always visible, full name in `title`). My files note under the title, formal: the list is temporary, only in this browser, gone when files expire or browser data is cleared (it does NOT disappear on refresh: localStorage). Password chip says "إضافة كلمة مرور" / "محمي بكلمة مرور".

26. Search, previews, dark mode (branch `feat/seo-dark-mode`, built on `feat/upload-polish`): `index.html` has Arabic-first title/description (+English), keywords, canonical, Open Graph + Twitter card (`public/og.png` 1200×630) and WebApplication JSON-LD (`alternateName` "دروب كود"); the domain `https://dropcode.fyi` is hard-coded there and in `public/robots.txt` / `public/sitemap.xml` (change all three if the domain changes). `lib/seo.ts setPageMeta` switches title/description with the language and adds `noindex` on share links (`/ABC23`). Visible FAQ section (5 questions with the search phrases, ar formal + en) in `InfoSections`: no hidden keyword text (search engines penalise it). Tab icon: `favicon.ico` (48/32/16 PNG-in-ICO) + SVG + 192 PNG; `npm run icons` also draws `og.png`. Dark mode: tokens overridden in `index.css` for `[data-theme=dark]` only: the site always opens light, even on a dark device (Emad's choice, 2026-12-11); header sun/moon button (`lib/theme.ts`, localStorage `dropcode.theme`) switches and remembers; `theme-color` meta follows. Cloudflare Web Analytics (Emad's decision 2026-12-10): Pages injects the cookieless beacon; the CSP allows `https://static.cloudflareinsights.com` (script) and `https://cloudflareinsights.com` (connect), and the privacy page says aggregated, cookieless visit statistics are used (no provider named). Root font clamp max raised to 200% so 4K screens at full resolution are not tiny.

27. 500 MB (branch `feat/500mb`): `ShareDtos.MAX_FILE_SIZE` and `format.ts MAX_FILE_BYTES` 500 MB. Lifetime tiers (Emad, 2026-12-10; `ShareService.maxLifetime` / `format.ts maxLifetimeMs`): up to 50 MB any option (7d), up to 150 MB (`VERY_LARGE_FILE_SIZE`) 24 h, above that 3 h; new expiry option `3h`; over 50 MB still 3 uploads/h per IP. Multipart part URLs 2 h, 4 h above 100 MB (`uploadWindow`), code reserved 30 min longer (`multipartPendingTtl`); last-download grace cap 4 h. Downloads still assemble the file in memory before saving, so iPhone/iPad Safari may run out of memory on big files: the receive page warns on iOS above `IOS_LARGE_DOWNLOAD_BYTES` (200 MB). Next step considered for 1 GB: decrypt in the service worker and stream to the browser's download manager (keeps E2E); fallback idea (Emad's): big files without a password unencrypted. Tested before deploy on the real dev bucket and in the iPhone 11 simulator (simulator memory is not a real phone's).

Deploy happens only when the project is 100% ready (Emad's decision).

Deploy started 2026-12-10. Domain **dropcode.fyi** (bought by Emad on Cloudflare Registrar, auto-renew on, $5.20/yr): frontend `https://dropcode.fyi`, API `https://api.dropcode.fyi`. R2 prod bucket `dropcode-prod` (location hint EEUR, CORS `https://dropcode.fyi` PUT/GET, lifecycle: delete `objects/` after 8 days + default multipart abort rule, public dev URL off; Account API token scoped to it only, kept in Emad's Passwords). Turnstile widget `Dropcode` for `dropcode.fyi`, Managed, no pre-clearance; site key (public) `0x4AAAAAAGoiE1t2oub0Kncy`, secret in Emad's Passwords. Railway: setup starts on the Free plan (sleeps after 5–10 min without outbound traffic, 0.5 GB/service, **no custom domains**); upgrade to Hobby before linking `api.dropcode.fyi` (always on, then set the $15 usage limit). Compared Render/Fly/Northflank/Koyeb on 2026-12-10: Emad chose Railway. Railway Redis: use `SPRING_DATA_REDIS_URL=${{Redis.REDIS_URL}}` (the password reference gave WRONGPASS). Found after first deploy: Railway's edge answers for `api.dropcode.fyi` when contacted directly (around Cloudflare), so `OriginSecretFilter` requires header `X-Origin-Verify` = `ORIGIN_SECRET` (Cloudflare Transform Rule adds it; `/actuator/health` exempt, exact path); `ProductionConfigCheck` refuses to start without a 32+ char `ORIGIN_SECRET` when trusting Cloudflare. `main` is protected on GitHub (PR required, 0 approvals, checks backend/frontend/e2e required, no bypass for admins): every change goes through a feature branch + PR.

Notes: Emad wants few pushes — commit locally on a feature branch and push/PR/merge only at big milestones (several roadmap items together) or when asked. `gh` CLI is not installed — Claude opens/merges PRs via the built-in browser (Emad signed in to GitHub there). In Claude's shell `docker` is not on PATH; use `/Applications/Docker.app/Contents/Resources/bin/docker` (`/usr/local/bin/docker` points to OrbStack).

## Roadmap after storage

1. **ShareRepository (Redis)** — key `share:{code}` (Hash): `objectKey`, `size`, `status` (PENDING|READY), `remaining`, `protected`, `authHash`, `salt`, `encMeta`, `failedAttempts`, `expiresAt`. TTL = expiry (15 min while PENDING). Create with `SET NX`/`HSETNX` semantics to avoid code collisions (retry on clash). `expiry:index` sorted set (score = expiresAt) for R2 cleanup. Object keys `objects/{uuid}` (never contain the code or filename).
2. **Lua script** for atomic download decrement (`remaining > 0` check + decrement in one op); concurrency test with 100 parallel requests.
3. **ShareService + ShareController** — `/api/v1`:
   - `POST /shares` → validate size ≤ 100MB (was 30), options; create PENDING; return code + presigned PUT (10 min) with signed Content-Length.
   - `POST /shares/{code}/complete` → `HeadObject` size check → READY, final TTL.
   - `GET /shares/{code}` → protected?, size, expiresAt. Unknown/expired = same generic 404.
   - `POST /shares/{code}/download` → verify authToken (if protected), atomic decrement, presigned GET (60s) + `encMeta` + `salt`. When remaining hits 0: delete key now, delete R2 object after a size-based grace (2–60 min).
   - Errors as `ProblemDetail` (RFC 9457).
   - Options: downloads 1/3/5/10/30 (default 1; 30 added later); expiry 15m/1h/24h/7d (default 15m, Emad's choice; was 10m/…/24h).
4. **Cleanup job** — `@Scheduled` every 5 min reading `expiry:index`; plus R2 lifecycle rule deleting objects older than 8 days.
5. **Security** — Bucket4j limits (lookup 10/min & 50/h per IP; upload 10/h; wrong passwords limited **per IP** (5/15 min; plus Turnstile per file after 100 wrong passwords from all IPs) — **never lock or delete the share** on wrong passwords: one recipient typing it wrong must not block everyone else it was shared with (Emad's decision); Turnstile after 3 bad codes). IP from `CF-Connecting-IP`. Spring Security (Argon2 from spring-security-crypto), CORS frontend-only, HSTS/CSP/nosniff, constant-time compare, Dependabot.
   - Encryption (browser, Web Crypto): protected files → PBKDF2-SHA256 600k iters + random salt → 64 bytes: first 32 = AES-256-GCM key (never leaves device), last 32 = `authToken` sent to server, stored as Argon2id hash. Unprotected → random key stored in Redis (not E2E; UI says so). Filename encrypted too (`encMeta`).
6. **Frontend** — Vite + React + TS + Tailwind; upload page (drop zone, advanced options collapsed, progress, code + copy + link + QR), download page (5 auto-advancing boxes, `/{code}` deep link), i18n ar/en, PWA + Android Share Target, OpenAPI-generated types (springdoc-openapi).
7. **Deploy (Railway)** — backend from `backend/Dockerfile`, Railway Redis on private network, wait-for-CI, healthcheck `/actuator/health`, custom domain `api.<domain>` via Cloudflare, usage limit ~$15. R2 bucket CORS: allow PUT/GET from frontend origin only. Frontend on Cloudflare Pages.
8. **Polish** — Playwright E2E, README with live link + GIF + architecture diagram, ADRs in `docs/adr/`, SonarCloud, JaCoCo.

Testing stack: JUnit 5 + AssertJ + Mockito, Testcontainers (Redis), MockMvc, Vitest, Playwright.

Full plan document: https://claude.ai/artifact/B3YDNVZdrUMUghWx91MqEL
