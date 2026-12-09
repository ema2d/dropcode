/** Admin API calls. Relative URLs: the local dev server proxies /api to the real API. */

export type DayStats = {
  date: string
  uploads: number
  uploadedBytes: number
  protectedUploads: number
  downloads: number
  ownerDeletes: number
  adminDeletes: number
  reports: number
  rateLimited: number
  captchas: number
  installs: number
}
export type StatsResponse = { days: DayStats[]; activeShares: number; openReports: number }
export type ReportReason = 'ILLEGAL' | 'MALWARE' | 'SCAM' | 'COPYRIGHT' | 'OTHER'
export type Report = { id: string; code: string; reason: ReportReason; details?: string; contact?: string; createdAt: string }

export type AuditEntry = {
  id: string
  at: string
  type: 'CREATED' | 'UPLOADED' | 'DOWNLOADED' | 'WRONG_PASSWORD' | 'OWNER_DELETED' | 'ADMIN_DELETED' | 'REPORTED' | 'FILE_REMOVED'
  shareId?: string
  code?: string
  ip?: string
  country?: string
  device?: string
  userAgent?: string
  size?: number
  passwordProtected?: boolean
  expiry?: string
  downloads?: number
  remaining?: number
}

export class AdminError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`)
  }
}

export const TOKEN_KEY = 'dropcode.admin.token'

async function request(path: string, token: string, init: RequestInit = {}): Promise<Response> {
  let response: Response
  try {
    response = await fetch(path, { ...init, headers: { 'X-Admin-Token': token } })
  } catch {
    throw new AdminError(0)
  }
  if (!response.ok) throw new AdminError(response.status)
  return response
}

export const adminApi = {
  stats: async (token: string, days: number) =>
    (await (await request(`/api/v1/admin/stats?days=${days}`, token)).json()) as StatsResponse,
  reports: async (token: string) => (await (await request('/api/v1/admin/reports', token)).json()) as Report[],
  dismissReport: (token: string, id: string) =>
    request(`/api/v1/admin/reports/${encodeURIComponent(id)}`, token, { method: 'DELETE' }),
  /** true = deleted now, false = already gone (404) */
  /** q: a code, an IP or a share id; empty = the latest events. Newest first. */
  audit: async (token: string, q: string, limit = 300) =>
    (await (await request(`/api/v1/admin/audit?q=${encodeURIComponent(q)}&limit=${limit}`, token)).json()) as AuditEntry[],
  /** The whole log as a CSV file. */
  auditCsv: async (token: string) => (await request('/api/v1/admin/audit.csv', token)).blob(),
  deleteShare: async (token: string, code: string) => {
    try {
      await request(`/api/v1/admin/shares/${encodeURIComponent(code)}`, token, { method: 'DELETE' })
      return true
    } catch (e) {
      if (e instanceof AdminError && e.status === 404) return false
      throw e
    }
  },
}
