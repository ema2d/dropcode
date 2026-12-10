# Deploy

Production layout: **Railway** runs the API and Redis, **Cloudflare Pages** serves the frontend, **R2** stores files.
Replace `example.com` with your domain: frontend `example.com`, API `api.example.com`.

## 1. Cloudflare R2 (dashboard → R2)

1. Create bucket `dropcode-prod`.
2. **API token**: R2 → Manage API tokens → *Object Read & Write*, scoped to `dropcode-prod` only. Note the Access Key ID, Secret and Account ID.
3. **CORS** (bucket → Settings → CORS policy):
   ```json
   [
     {
       "AllowedOrigins": ["https://example.com"],
       "AllowedMethods": ["PUT", "GET"],
       "AllowedHeaders": ["*"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
4. **Lifecycle rules** (bucket → Settings → Object lifecycle rules), the safety nets behind the cleanup job:
   - delete objects with prefix `objects/` after **8 days**;
   - **abort incomplete multipart uploads after 1 day** (a large upload that was never finished leaves invisible parts that are still billed as storage).

## 2. Cloudflare Turnstile (dashboard → Turnstile)

Add a widget for `example.com` (mode *Managed*). You get a **site key** (frontend) and a **secret key** (backend).

## 3. Railway (railway.com)

1. New project → **Add Redis**.
2. **New service → GitHub repo** `ema2d/dropcode`:
   - Settings → *Root directory*: `backend` (Railway finds `backend/Dockerfile`).
   - Settings → *Wait for CI*: on. Healthcheck path: `/actuator/health`.
   - Serverless: **off** (the cleanup job must keep running).
   - Usage limit: about $15.
3. Service **Variables**:

   | Name | Value |
   |---|---|
   | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | from step 1 |
   | `SPRING_PROFILES_ACTIVE` | `prod` (JSON logs, see below) |
   | `R2_BUCKET` | `dropcode-prod` |
   | `REDIS_HOST` | `${{Redis.RAILWAY_PRIVATE_DOMAIN}}` |
   | `REDIS_PORT` | `${{Redis.REDISPORT}}` |
   | `SPRING_DATA_REDIS_PASSWORD` | `${{Redis.REDISPASSWORD}}` |
   | `CORS_ALLOWED_ORIGINS` | `https://example.com` |
   | `TURNSTILE_SECRET_KEY` | secret from step 2 |
   | `TRUST_CLOUDFLARE_HEADER` | `true` (required: `api.example.com` must be proxied by Cloudflare, orange cloud) |
   | `ORIGIN_SECRET` | output of `openssl rand -hex 32`; the same value goes into the Cloudflare Transform Rule below |
   | `ADMIN_TOKEN` | output of `openssl rand -hex 32` (turns on the admin endpoints for reports; leave unset to keep them off) |
   | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Telegram alert for every new report (see below; both unset = no alerts) |

   `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75` is already set in the Dockerfile.
4. Settings → Networking → **Custom domain** `api.example.com`, then add the CNAME Railway shows in Cloudflare DNS.
5. Settings → Networking: do not generate a public `*.up.railway.app` domain.
6. **Origin secret** (Cloudflare dashboard → your domain → Rules → Transform Rules → *Modify Request Header* → Create rule):
   - When: *Hostname* equals `api.example.com`
   - Then: *Set static*, header `X-Origin-Verify`, value = `ORIGIN_SECRET`

   Railway's edge also answers for `api.example.com` when someone connects to it directly, skipping Cloudflare, and such a request could carry a fake `CF-Connecting-IP`. With the rule, only Cloudflare knows the secret; the API refuses every request without it (403), except `/actuator/health` for Railway's healthcheck. Check: `curl --connect-to api.example.com:443:<railway CNAME target>:443 https://api.example.com/api/v1/shares/ABC23` must return 403.
   Order when turning it on: Cloudflare rule first, then the Railway variable, then deploy the code.

The `prod` profile refuses to start with unsafe settings (Turnstile test secret, `localhost` or `*` in CORS, `TRUST_CLOUDFLARE_HEADER` off, `ORIGIN_SECRET` missing or shorter than 32 characters, an `ADMIN_TOKEN` shorter than 32 characters). The deploy log lists each problem. Railway's healthcheck then fails, so the previous version keeps running.
It also turns off `/v3/api-docs`; `/actuator/health` never shows details.

> With `TRUST_CLOUDFLARE_HEADER=true`, requests must only reach the API through Cloudflare, otherwise a client could send a fake `CF-Connecting-IP` to dodge rate limits. `ORIGIN_SECRET` + the Transform Rule enforce that.

### Logs

With `SPRING_PROFILES_ACTIVE=prod`, every log line is one JSON object (Elastic Common Schema). In Railway's log view you can filter by field, for example `@requestId:3f2c9a1b-...`, or by `@log.logger:dropcode.access` for the access log.
- Every response has an `X-Request-Id` header. Unexpected errors show its first 8 characters to the user as "Ref", so a user report leads straight to the matching log lines.
- The access log masks share codes (`/api/v1/shares/*****`) and records no IP addresses. Who uploaded and downloaded what is kept separately in the file log (admin dashboard → "سجل الملفات", or `GET /api/v1/admin/audit`). Set `AUDIT_RETENTION_DAYS` to delete entries after that many days; unset = kept.

### Admin dashboard (runs on your computer only)

Create the admin token once with `openssl rand -hex 32`, keep it in a password manager, and set it as `ADMIN_TOKEN` in Railway.

The dashboard (stats, reports, delete a file) is never deployed. Run it from the Terminal in `frontend/`:

```bash
ADMIN_API_URL=https://api.example.com npm run admin
```

Open http://127.0.0.1:5174 and paste your `ADMIN_TOKEN`. The dashboard's own dev server forwards `/api/` to the API, so no CORS rule is needed and the page exists only on your machine. Without `ADMIN_API_URL` it talks to the local backend (`http://localhost:8080`).

- Reports never delete anything by themselves. Each one logs `WARN New report <id> (<reason>)`.
- A missing or wrong token answers 404. Ten wrong tokens from one IP in 15 minutes block that IP for the rest of the window; correct use is never limited.
- Stats are daily totals only (`stats:day:YYYY-MM-DD`, kept ~400 days, Asia/Riyadh days): no codes, IPs or names.

Without the dashboard, the same calls work with curl:

```bash
curl -H "X-Admin-Token: your-admin-token" https://api.example.com/api/v1/admin/reports
```

### Telegram alerts for reports

1. In Telegram, open **@BotFather** → `/newbot` → pick a name. Copy the token it gives you: that is `TELEGRAM_BOT_TOKEN`.
2. Send any message to your new bot, then open `https://api.telegram.org/bot<token>/getUpdates` in your browser and copy `"chat":{"id": ...}`: that is `TELEGRAM_CHAT_ID`.
3. Set both in Railway. Every new report sends you a message (plain text, at most 20 per hour in total; reports beyond that are still stored).

## 4. Cloudflare Pages (dashboard → Workers & Pages → Create → Pages → Connect to Git)

- Repository `ema2d/dropcode`, production branch `main`
- Root directory: `frontend`, build command `npm run build`, output `dist`
- Environment variables: `NODE_VERSION=24`, `VITE_API_URL=https://api.example.com`, `VITE_TURNSTILE_SITE_KEY=<site key>`
- Custom domain: `example.com`

Deep links such as `example.com/K7M2Q` work because Pages serves `index.html` for unknown paths when there is no `404.html`. Security headers (`dist/_headers`) are written by the build from `frontend/src/lib/security-headers.ts`; the CSP allows connections only to `VITE_API_URL`, R2 and Turnstile, so set `VITE_API_URL` before building.

## 5. Check

```bash
curl https://api.example.com/actuator/health
```
should return `{"status":"UP"}`. Then upload a file on one device and download it with the code on another.
