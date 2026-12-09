import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { formatBytes } from '../src/lib/format'
import { AdminError, adminApi, type AuditEntry } from './api'

const LOCALE = 'ar-SA'
const EVENT_LABELS: Record<AuditEntry['type'], string> = {
  CREATED: 'بدأ الرفع',
  UPLOADED: 'اكتمل الرفع',
  DOWNLOADED: 'تحميل',
  WRONG_PASSWORD: 'كلمة مرور خاطئة',
  OWNER_DELETED: 'حذفه صاحبه',
  ADMIN_DELETED: 'حذفه الأدمن',
  REPORTED: 'بلاغ',
  FILE_REMOVED: 'حُذف الملف من التخزين',
}
const EXPIRY_LABELS: Record<string, string> = { '15m': '١٥ دقيقة', '1h': 'ساعة', '24h': '٢٤ ساعة', '7d': '٧ أيام' }

const when = (iso: string) =>
  new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'medium', calendar: 'gregory' }).format(new Date(iso))

type Group = { key: string; code?: string; events: AuditEntry[]; created?: AuditEntry }

/** Events of the same share (codes are reused over time, so the share id is what ties them). */
export function groupByShare(entries: AuditEntry[]): Group[] {
  const groups = new Map<string, Group>()
  for (const e of entries) {
    const key = e.shareId ?? `code:${e.code ?? '?'}`
    const group = groups.get(key) ?? { key, code: e.code, events: [] }
    group.events.push(e)
    group.code ??= e.code
    if (e.type === 'CREATED') group.created = e
    groups.set(key, group)
  }
  return [...groups.values()]
}

/** The file log: who uploaded and downloaded what, and when. Search by code, IP or share id. */
export function FileLog({ token }: { token: string }) {
  const [query, setQuery] = useState('')
  const [entries, setEntries] = useState<AuditEntry[]>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const search = useCallback(
    async (q: string) => {
      setBusy(true)
      setError(undefined)
      try {
        setEntries(await adminApi.audit(token, q.trim()))
      } catch (e) {
        setError(e instanceof AdminError && e.status === 0 ? 'ما قدرت أوصل للسيرفر.' : 'صار خطأ في جلب السجل.')
      } finally {
        setBusy(false)
      }
    },
    [token],
  )

  useEffect(() => {
    void search('')
  }, [search])

  async function exportCsv() {
    const blob = await adminApi.auditCsv(token)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `dropcode-file-log-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void search(query)
  }

  const groups = entries ? groupByShare(entries) : []

  return (
    <section aria-labelledby="log-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="log-title" className="text-2xl font-bold">سجل الملفات</h2>
          <p className="mt-1 text-sm text-muted">كل عملية رفع وتحميل وحذف، مع الوقت والعنوان والدولة والجهاز. بدون الملفات أو أسمائها.</p>
        </div>
        <button type="button" onClick={() => void exportCsv()} className="h-10 rounded-full border border-line px-4 text-sm font-medium hover:border-ink">
          تصدير CSV
        </button>
      </div>

      <form onSubmit={submit} className="mt-4 flex gap-2">
        <label htmlFor="log-q" className="sr-only">بحث بالكود أو عنوان IP</label>
        <input
          id="log-q"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          dir="ltr"
          placeholder="ABC23 · 203.0.113.7"
          className="h-11 flex-1 rounded-2xl border border-field bg-card px-4 font-mono outline-none focus:border-ink"
        />
        <button type="submit" disabled={busy} className="h-11 rounded-2xl bg-ink px-5 text-sm font-medium text-paper disabled:opacity-50">
          {busy ? '…' : 'بحث'}
        </button>
        {query && (
          <button type="button" onClick={() => { setQuery(''); void search('') }} className="h-11 rounded-2xl border border-line px-4 text-sm">
            الكل
          </button>
        )}
      </form>

      {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
      {entries && groups.length === 0 && <p className="mt-4 rounded-3xl border border-line bg-card p-6 text-muted">ما فيه نتائج.</p>}

      <ul className="mt-4 space-y-3">
        {groups.map((g) => (
          <li key={g.key} className="rounded-3xl border border-line bg-card p-5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {g.code && <span dir="ltr" className="rounded-lg border border-field bg-paper px-2 py-0.5 font-mono font-semibold tracking-widest">{g.code}</span>}
              {g.created && (
                <span className="text-sm text-muted">
                  <bdi dir="ltr">{formatBytes(g.created.size ?? 0, LOCALE)}</bdi>
                  {' · '}{g.created.passwordProtected ? 'بكلمة مرور' : 'بدون كلمة مرور'}
                  {g.created.expiry && ` · ${EXPIRY_LABELS[g.created.expiry] ?? g.created.expiry}`}
                  {g.created.downloads && ` · التحميلات المسموحة: ${new Intl.NumberFormat(LOCALE).format(g.created.downloads)}`}
                </span>
              )}
            </div>
            <table className="mt-3 w-full text-sm">
              <thead className="text-muted">
                <tr>
                  <th className="py-1.5 text-start font-medium">الوقت</th>
                  <th className="py-1.5 text-start font-medium">العملية</th>
                  <th className="py-1.5 text-start font-medium">العنوان</th>
                  <th className="py-1.5 text-start font-medium">الدولة</th>
                  <th className="py-1.5 text-start font-medium">الجهاز</th>
                </tr>
              </thead>
              <tbody>
                {[...g.events].reverse().map((e) => (
                  <tr key={e.id} className="border-t border-line align-top">
                    <td className="py-1.5 pe-3 whitespace-nowrap">{when(e.at)}</td>
                    <td className={`py-1.5 pe-3 font-medium ${e.type === 'WRONG_PASSWORD' || e.type === 'REPORTED' ? 'text-bad' : ''}`}>
                      {EVENT_LABELS[e.type] ?? e.type}
                      {e.type === 'DOWNLOADED' && e.remaining !== undefined && (
                        <span className="font-normal text-muted"> (باقي {new Intl.NumberFormat(LOCALE).format(e.remaining)})</span>
                      )}
                    </td>
                    <td className="py-1.5 pe-3 font-mono"><bdi dir="ltr">{e.ip ?? '—'}</bdi></td>
                    <td className="py-1.5 pe-3">{e.country ?? '—'}</td>
                    <td className="py-1.5" title={e.userAgent}>{e.device ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </li>
        ))}
      </ul>
    </section>
  )
}
