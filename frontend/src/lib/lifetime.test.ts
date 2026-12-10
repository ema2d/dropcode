import { describe, expect, it } from 'vitest'
import { maxLifetimeMs } from './format'

const MB = 1024 * 1024
const HOUR = 60 * 60 * 1000

describe('maxLifetimeMs (same tiers as the server)', () => {
  it('lets small files live up to 7 days, up to 150 MB a day, bigger ones 3 hours', () => {
    expect(maxLifetimeMs(50 * MB)).toBe(7 * 24 * HOUR)
    expect(maxLifetimeMs(50 * MB + 1)).toBe(24 * HOUR)
    expect(maxLifetimeMs(150 * MB)).toBe(24 * HOUR)
    expect(maxLifetimeMs(150 * MB + 1)).toBe(3 * HOUR)
    expect(maxLifetimeMs(500 * MB)).toBe(3 * HOUR)
  })
})
