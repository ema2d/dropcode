import { describe, expect, it } from 'vitest'
import { securityHeaders } from './security-headers'

describe('securityHeaders', () => {
  const headers = securityHeaders('https://api.dropcode.app/some/path')
  const csp = headers.split('\n').find((l) => l.includes('Content-Security-Policy'))!

  it('lets the page talk only to our API, R2 and Turnstile', () => {
    expect(csp).toContain("connect-src 'self' https://api.dropcode.app https://*.r2.cloudflarestorage.com https://challenges.cloudflare.com https://cloudflareinsights.com;")
    // only the visit counter's own script host is added, not a wildcard
    expect(csp).toContain("script-src 'self' https://challenges.cloudflare.com https://static.cloudflareinsights.com;")
    expect(csp).not.toMatch(/connect-src[^;]* https:;/)
    expect(csp).not.toContain("'unsafe-eval'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("font-src 'self' data:")
    expect(csp).toContain("frame-ancestors 'none'")
  })

  it('applies to every path', () => {
    expect(headers).toMatch(/^\/\*$/m)
    expect(headers).toContain('X-Content-Type-Options: nosniff')
    expect(headers).toContain('Cross-Origin-Opener-Policy: same-origin')
  })
})
