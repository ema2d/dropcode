import type { DayStats } from './api'

export type Totals = {
  uploads: number
  downloads: number
  uploadedBytes: number
  protectedUploads: number
  reports: number
  rateLimited: number
  captchas: number
  deletes: number
  installs: number
}

export function totals(days: DayStats[]): Totals {
  const sum = (pick: (d: DayStats) => number) => days.reduce((n, d) => n + pick(d), 0)
  return {
    uploads: sum((d) => d.uploads),
    downloads: sum((d) => d.downloads),
    uploadedBytes: sum((d) => d.uploadedBytes),
    protectedUploads: sum((d) => d.protectedUploads),
    reports: sum((d) => d.reports),
    rateLimited: sum((d) => d.rateLimited),
    captchas: sum((d) => d.captchas),
    deletes: sum((d) => d.ownerDeletes + d.adminDeletes),
    installs: sum((d) => d.installs ?? 0),
  }
}

/** Share of protected uploads, 0..1 (0 when nothing was uploaded). */
export function protectedShare(t: Totals): number {
  return t.uploads === 0 ? 0 : t.protectedUploads / t.uploads
}

/**
 * A round top for the chart's y axis: 1, 2, 5 × 10^n at or above the largest value, never 0.
 * With {@code integer} the middle tick (top / 2) is a whole number too: no "half a download".
 */
export function niceMax(max: number, { integer = false } = {}): number {
  if (max <= 0) return integer ? 2 : 4
  const power = 10 ** Math.floor(Math.log10(max))
  const steps = integer && power === 1 ? [2, 4, 10] : [1, 2, 5, 10]
  for (const step of steps) {
    if (step * power >= max) return step * power
  }
  return 10 * power
}

/** Like niceMax, but round in the unit the axis shows (KB, MB, ...), so ticks read 200 KB, not 195.3 KB. */
export function niceBytesMax(max: number): number {
  if (max <= 0) return 4 * 1024
  const unit = 1024 ** Math.min(3, Math.floor(Math.log(Math.max(max, 1)) / Math.log(1024)))
  return niceMax(max / unit) * unit
}
