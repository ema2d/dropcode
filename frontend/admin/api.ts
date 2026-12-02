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
}
export type StatsResponse = { days: DayStats[]; activeShares: number; openReports: number }
export type ReportReason = 'ILLEGAL' | 'MALWARE' | 'SCAM' | 'COPYRIGHT' | 'OTHER'
export type Report = { id: string; code: string; reason: ReportReason; details?: string; contact?: string; createdAt: string }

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
