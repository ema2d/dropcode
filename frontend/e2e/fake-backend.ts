import type { Page, Route } from '@playwright/test'

export const API = 'http://api.test'
const R2 = 'https://r2.test'
const CODES = ['ABC23', 'XYZ45', 'K7M2Q', 'HJ8PW']
// Same rules as the real API (ShareService)
const MULTIPART_THRESHOLD = 16 * 1024 * 1024
const PART_SIZE = 8 * 1024 * 1024
const LARGE_FILE_SIZE = 50 * 1024 * 1024

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
  'Access-Control-Allow-Headers': 'Content-Type, X-Turnstile-Token, X-Owner-Token',
}

/** Stands in for the Turnstile script: renders a button that "solves" the challenge. */
const FAKE_TURNSTILE = `
window.turnstile = {
  render(el, options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'I am human';
    b.onclick = () => options.callback('fake-turnstile-token');
    el.appendChild(b);
    return 'widget-1';
  },
  remove() {},
};`

interface StoredShare {
  code: string
  size: number
  protected: boolean
  encMeta: string
  authToken?: string
  salt?: string
  fileKey?: string
  remaining: number
  ready: boolean
  ownerToken: string
}

/** In-memory fake of the Dropcode API (same JSON contract), R2 and Turnstile. */
export class FakeBackend {
  readonly shares = new Map<string, StoredShare>()
  /** What R2 received: the ciphertext the browser uploaded. */
  readonly objects = new Map<string, Buffer>()
  /** Parts of large uploads, per code, until /complete joins them. */
  readonly parts = new Map<string, Map<number, Buffer>>()
  /** Highest number of part PUTs in flight at once (the app should keep it small). */
  maxPartsInFlight = 0
  private partsInFlight = 0
  readonly turnstileTokens: string[] = []
  /** "Report a file" submissions, as the API received them. */
  readonly reports: Array<{ code: string; reason: string; details?: string; contact?: string }> = []
  /** Anonymous events the app reported (e.g. INSTALLED). */
  readonly events: string[] = []
  captchaRequired = false
  private next = 0

  async install(page: Page) {
    await page.route(`${API}/**`, (route) => this.handleApi(route))
    await page.route(`${R2}/**`, (route) => this.handleR2(route))
    await page.route('https://challenges.cloudflare.com/**', (route) =>
      route.fulfill({ contentType: 'text/javascript', body: FAKE_TURNSTILE }),
    )
  }

  private async handleApi(route: Route) {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const path = new URL(request.url()).pathname

    if (request.method() === 'POST' && path === '/api/v1/events') {
      this.events.push(request.postDataJSON().type)
      return route.fulfill({ status: 204, headers: CORS })
    }

    if (request.method() === 'POST' && path === '/api/v1/reports') {
      this.reports.push(request.postDataJSON())
      return route.fulfill({ status: 202, headers: CORS })
    }

    if (request.method() === 'POST' && path === '/api/v1/shares') {
      const body = request.postDataJSON()
      const tooLong = body.size > 150 * 1024 * 1024 ? ['24h', '7d'] : body.size > LARGE_FILE_SIZE ? ['7d'] : []
      if (tooLong.includes(body.expiry)) {
        return json(route, 400, { code: 'INVALID_REQUEST', detail: 'That expiry is too long for a file this size.' })
      }
      const code = CODES[this.next++ % CODES.length]
      this.shares.set(code, {
        code,
        size: body.size,
        protected: body.protected,
        encMeta: body.encMeta,
        authToken: body.authToken,
        salt: body.salt,
        fileKey: body.fileKey,
        remaining: body.downloads ?? 1,
        ready: false,
        ownerToken: `owner-${code}`,
      })
      return json(route, 201, {
        code,
        ownerToken: `owner-${code}`,
        upload:
          body.size > MULTIPART_THRESHOLD
            ? {
                partSize: PART_SIZE,
                headers: {},
                expiresAt: new Date(Date.now() + 2_700_000).toISOString(),
                parts: Array.from({ length: Math.ceil(body.size / PART_SIZE) }, (_, i) => ({
                  number: i + 1,
                  url: `${R2}/parts/${code}/${i + 1}`,
                  headers: {},
                })),
              }
            : { url: `${R2}/objects/${code}`, headers: {}, expiresAt: new Date(Date.now() + 600_000).toISOString() },
      })
    }

    const match = path.match(/^\/api\/v1\/shares\/([^/]+)(\/complete|\/download|\/owner)?$/)
    if (!match) return json(route, 404, { code: 'SHARE_NOT_FOUND' })
    const [, code, action] = match
    const share = this.shares.get(code)

    // My files: the owner token decides, and a wrong one looks like an unknown code
    if (action === '/owner' || request.method() === 'DELETE') {
      if (!share || request.headers()['x-owner-token'] !== share.ownerToken) return json(route, 404, { code: 'SHARE_NOT_FOUND' })
      if (request.method() === 'DELETE') {
        this.shares.delete(code)
        this.objects.delete(code)
        return route.fulfill({ status: 204, headers: CORS })
      }
      return json(route, 200, {
        status: share.ready ? 'READY' : 'PENDING',
        size: share.size,
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
        downloadsLeft: share.remaining,
        protected: share.protected,
      })
    }

    if (this.captchaRequired) {
      const token = request.headers()['x-turnstile-token']
      if (!token) return json(route, 403, { code: 'CAPTCHA_REQUIRED' })
      this.turnstileTokens.push(token)
      this.captchaRequired = false
    }

    const expiresAt = new Date(Date.now() + 86_400_000).toISOString()

    if (action === '/complete') {
      if (!share) return json(route, 404, { code: 'SHARE_NOT_FOUND' })
      const parts = this.parts.get(code)
      if (parts) {
        // like R2 CompleteMultipartUpload: join the parts in order
        this.objects.set(code, Buffer.concat([...parts.entries()].sort(([a], [b]) => a - b).map(([, p]) => p)))
        this.parts.delete(code)
      }
      if (this.objects.get(code)?.length !== share.size) return json(route, 409, { code: 'UPLOAD_NOT_FINISHED' })
      share.ready = true
      return json(route, 200, { code, expiresAt, downloadsLeft: share.remaining })
    }

    if (!share?.ready) return json(route, 404, { code: 'SHARE_NOT_FOUND' })

    if (action === '/download') {
      const authToken = request.postDataJSON()?.authToken
      if (share.protected && authToken !== share.authToken) return json(route, 401, { code: 'WRONG_PASSWORD' })
      share.remaining--
      if (share.remaining === 0) this.shares.delete(code)
      return json(route, 200, {
        url: `${R2}/objects/${code}`,
        encMeta: share.encMeta,
        fileKey: share.fileKey,
        downloadsLeft: share.remaining,
      })
    }

    // like the real API: the encrypted name and key only for shares without a password
    return json(route, 200, {
      protected: share.protected,
      size: share.size,
      expiresAt,
      salt: share.salt,
      encMeta: share.protected ? undefined : share.encMeta,
      fileKey: share.protected ? undefined : share.fileKey,
    })
  }

  private async handleR2(route: Route) {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const path = new URL(request.url()).pathname
    const part = path.match(/^\/parts\/([^/]+)\/(\d+)$/)
    if (part && request.method() === 'PUT') {
      this.partsInFlight++
      this.maxPartsInFlight = Math.max(this.maxPartsInFlight, this.partsInFlight)
      // a real network is slower than encrypting the next part, so parts overlap
      await new Promise((r) => setTimeout(r, 400))
      this.partsInFlight--
      const parts = this.parts.get(part[1]) ?? new Map<number, Buffer>()
      parts.set(Number(part[2]), request.postDataBuffer() ?? Buffer.alloc(0))
      this.parts.set(part[1], parts)
      return route.fulfill({ status: 200, headers: CORS })
    }
    const code = path.split('/').pop()!
    if (request.method() === 'PUT') {
      this.objects.set(code, request.postDataBuffer() ?? Buffer.alloc(0))
      return route.fulfill({ status: 200, headers: CORS })
    }
    const object = this.objects.get(code)
    return object
      ? route.fulfill({ status: 200, headers: { ...CORS, 'Content-Type': 'application/octet-stream' }, body: object })
      : route.fulfill({ status: 404, headers: CORS })
  }
}

function json(route: Route, status: number, body: unknown) {
  return route.fulfill({
    status,
    headers: { ...CORS, 'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json' },
    body: JSON.stringify(body),
  })
}
