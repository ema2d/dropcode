import { describe, expect, it } from 'vitest'
import type { DayStats } from './api'
import { niceBytesMax, niceMax, protectedShare, totals } from './summary'

const day = (over: Partial<DayStats>): DayStats => ({
  date: '2026-12-01', uploads: 0, uploadedBytes: 0, protectedUploads: 0, downloads: 0,
  ownerDeletes: 0, adminDeletes: 0, reports: 0, rateLimited: 0, captchas: 0, installs: 0, ...over,
})

describe('admin summary', () => {
  it('adds up the days', () => {
    const t = totals([day({ uploads: 3, protectedUploads: 1, ownerDeletes: 1 }), day({ uploads: 1, adminDeletes: 2, downloads: 5 })])
    expect(t).toMatchObject({ uploads: 4, downloads: 5, deletes: 3, protectedUploads: 1 })
    expect(protectedShare(t)).toBe(0.25)
    expect(protectedShare(totals([]))).toBe(0)
  })

  it('rounds the chart top up to 1, 2 or 5 times a power of ten', () => {
    expect(niceMax(0)).toBe(4)
    expect(niceMax(3)).toBe(5)
    expect(niceMax(7)).toBe(10)
    expect(niceMax(18)).toBe(20)
    expect(niceMax(120)).toBe(200)
    expect(niceMax(5_000_000)).toBe(5_000_000)
  })

  it('keeps the middle tick whole for counts', () => {
    expect(niceMax(0, { integer: true })).toBe(2)
    expect(niceMax(1, { integer: true })).toBe(2)
    expect(niceMax(3, { integer: true })).toBe(4)
    expect(niceMax(5, { integer: true })).toBe(10)
    expect(niceMax(30, { integer: true })).toBe(50)
  })

  it('rounds sizes in the unit shown', () => {
    expect(niceBytesMax(170_086)).toBe(200 * 1024)
    expect(niceBytesMax(3 * 1024 * 1024 + 5)).toBe(5 * 1024 * 1024)
    expect(niceBytesMax(700)).toBe(1000)
  })
})

describe('file log grouping', async () => {
  const { groupByShare } = await import('./FileLog')
  it('keeps events of the same share together, even when a code was reused', () => {
    const groups = groupByShare([
      { id: '3', at: '2026-12-09T10:02:00Z', type: 'DOWNLOADED', shareId: 'b', code: 'ABC23' },
      { id: '2', at: '2026-12-09T10:01:00Z', type: 'CREATED', shareId: 'b', code: 'ABC23', size: 10 },
      { id: '1', at: '2026-11-01T09:00:00Z', type: 'CREATED', shareId: 'a', code: 'ABC23' },
      { id: '0', at: '2026-11-01T08:00:00Z', type: 'REPORTED', code: 'XYZ45' },
    ])
    expect(groups.map((g) => g.key)).toEqual(['b', 'a', 'code:XYZ45'])
    expect(groups[0].events).toHaveLength(2)
    expect(groups[0].created?.size).toBe(10)
  })
})
