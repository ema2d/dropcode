import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Logo } from '../src/components/Logo'
import { Alert, PrimaryButton } from '../src/components/ui'
import { formatBytes } from '../src/lib/format'
import { AdminError, TOKEN_KEY, adminApi, type DayStats, type Report, type ReportReason, type StatsResponse } from './api'
import { DailyChart } from './DailyChart'
import { FileLog } from './FileLog'
import { niceBytesMax, niceMax, protectedShare, totals } from './summary'

const LOCALE = 'ar-SA'
const num = (n: number) => new Intl.NumberFormat(LOCALE).format(n)
const bytes = (n: number) => formatBytes(n, LOCALE)
const RANGES = [7, 30, 90] as const
const REASONS: Record<ReportReason, string> = {
  ILLEGAL: 'محتوى مخالف للأنظمة',
  MALWARE: 'فيروس أو برنامج ضار',
  SCAM: 'احتيال أو سرقة بيانات',
  COPYRIGHT: 'ينتهك حقوق غيره',
  OTHER: 'شي ثاني',
}
const countTop = (max: number) => niceMax(max, { integer: true })
const METRICS: ReadonlyArray<{
  id: string
  label: string
  value: (d: DayStats) => number
  format: (n: number) => string
  scaleTop: (max: number) => number
}> = [
  { id: 'uploads', label: 'ملفات انرفعت', value: (d) => d.uploads, format: num, scaleTop: countTop },
  { id: 'downloads', label: 'تحميلات', value: (d) => d.downloads, format: num, scaleTop: countTop },
  { id: 'bytes', label: 'الحجم المرفوع', value: (d) => d.uploadedBytes, format: bytes, scaleTop: niceBytesMax },
]

function errorMessage(e: unknown): string {
  if (e instanceof AdminError && e.status === 404) return 'المفتاح غلط، أو الأدمن مقفل في السيرفر (ADMIN_TOKEN مو محطوط).'
  if (e instanceof AdminError && e.status === 429) return 'محاولات كثيرة. انتظر دقيقة وجرب.'
  if (e instanceof AdminError && e.status === 0) return 'ما قدرت أوصل للسيرفر. تأكد إنه شغال.'
  return 'صار خطأ غير متوقع.'
}

/** Runs only on your computer (npm run admin). The token lives in this tab only. */
export function AdminApp() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? '')
  const signOut = () => {
    sessionStorage.removeItem(TOKEN_KEY)
    setToken('')
  }
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 pt-5 md:px-10 md:pt-7">
        <div className="flex items-center gap-3">
          <Logo />
          <span className="rounded-full bg-ink px-2.5 py-0.5 text-xs font-semibold text-paper">الأدمن</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted">
          <span>السيرفر:</span>
          <code dir="ltr" className="rounded-lg bg-sunk px-2 py-1 font-mono text-xs text-ink">{__ADMIN_API_URL__}</code>
          {token && (
            <button type="button" onClick={signOut} className="h-9 rounded-full px-3 font-medium hover:bg-card hover:text-ink">
              قفل
            </button>
          )}
        </div>
      </header>
      {token ? <Dashboard token={token} onBadToken={signOut} /> : <SignIn onToken={(t) => { sessionStorage.setItem(TOKEN_KEY, t); setToken(t) }} />}
    </div>
  )
}

function SignIn({ onToken }: { onToken: (token: string) => void }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string>()
  const [checking, setChecking] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setChecking(true)
    setError(undefined)
    try {
      await adminApi.stats(value.trim(), 1)
      onToken(value.trim())
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setChecking(false)
    }
  }

  return (
    <main className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-3xl font-bold">لوحة الأدمن</h1>
      <p className="mt-3 leading-relaxed text-muted">الصق مفتاح الأدمن (ADMIN_TOKEN). ينحفظ في هذا التبويب بس، ويروح لما تقفله.</p>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <label htmlFor="token" className="sr-only">مفتاح الأدمن</label>
        <input
          id="token"
          type="password"
          dir="ltr"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-12 w-full rounded-2xl border border-field bg-card px-4 font-mono outline-none focus:border-ink"
        />
        {error && <Alert>{error}</Alert>}
        <PrimaryButton type="submit" disabled={!value.trim() || checking} busyLabel={checking ? 'جاري التحقق…' : undefined}>
          دخول
        </PrimaryButton>
      </form>
    </main>
  )
}

function Dashboard({ token, onBadToken }: { token: string; onBadToken: () => void }) {
  const [range, setRange] = useState<(typeof RANGES)[number]>(30)
  const [stats, setStats] = useState<StatsResponse>()
  const [reports, setReports] = useState<Report[]>()
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(undefined)
    try {
      const [s, r] = await Promise.all([adminApi.stats(token, range), adminApi.reports(token)])
      setStats(s)
      setReports(r)
    } catch (e) {
      if (e instanceof AdminError && e.status === 404) return onBadToken()
      setError(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [token, range, onBadToken])

  useEffect(() => {
    void load()
  }, [load])

  const t = stats ? totals(stats.days) : undefined

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-5 py-10 md:px-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="الفترة" className="grid grid-cols-3 rounded-2xl bg-sunk p-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => setRange(r)}
              className={`h-10 rounded-xl px-4 text-sm font-medium ${range === r ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}
            >
              آخر {num(r)} يوم
            </button>
          ))}
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="h-10 rounded-full border border-line px-4 text-sm font-medium hover:border-ink disabled:opacity-50">
          {loading ? 'جاري التحديث…' : 'تحديث'}
        </button>
      </div>

      {error && <Alert>{error}</Alert>}

      {stats && t && (
        <>
          <section aria-label="الأرقام" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <Tile label="ملفات انرفعت" value={num(t.uploads)} />
            <Tile label="تحميلات" value={num(t.downloads)} />
            <Tile label="الحجم المرفوع" value={bytes(t.uploadedBytes)} />
            <Tile label="بكلمة مرور" value={`${new Intl.NumberFormat(LOCALE, { style: 'percent' }).format(protectedShare(t))}`} />
            <Tile label="ملفات شغالة الحين" value={num(stats.activeShares)} note="الآن، مو حسب الفترة" />
            <Tile label="بلاغات تنتظرك" value={num(stats.openReports)} strong={stats.openReports > 0} note="الآن" />
            <Tile label="مرات الحظر المؤقت" value={num(t.rateLimited)} note="محاولات كثيرة من نفس الجهاز" />
            <Tile label="مرات طلب التحقق" value={num(t.captchas)} note="Turnstile" />
            <Tile label="ثبّتوا التطبيق" value={num(t.installs)} note="أجهزة فتحت Dropcode كتطبيق أول مرة" />
          </section>

          <section aria-label="الرسوم" className="grid gap-4 lg:grid-cols-3">
            {METRICS.map((m) => (
              <DailyChart key={m.id} days={stats.days} value={m.value} format={m.format} label={m.label} scaleTop={m.scaleTop} />
            ))}
          </section>
        </>
      )}

      {reports && <Reports token={token} reports={reports} onChanged={load} />}

      <FileLog token={token} />
    </main>
  )
}

function Tile({ label, value, note, strong }: { label: string; value: string; note?: string; strong?: boolean }) {
  return (
    <div className={`rounded-3xl border p-5 ${strong ? 'border-accent bg-accent-soft' : 'border-line bg-card'}`}>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-3xl font-bold"><bdi dir="ltr">{value}</bdi></p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  )
}

function Reports({ token, reports, onChanged }: { token: string; reports: Report[]; onChanged: () => void }) {
  return (
    <section aria-labelledby="reports-title">
      <h2 id="reports-title" className="text-2xl font-bold">البلاغات</h2>
      {reports.length === 0 ? (
        <p className="mt-4 rounded-3xl border border-line bg-card p-6 text-muted">ما فيه بلاغات. 👌</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {reports.map((r) => <ReportRow key={r.id} token={token} report={r} onChanged={onChanged} />)}
        </ul>
      )}
    </section>
  )
}

function ReportRow({ token, report, onChanged }: { token: string; report: Report; onChanged: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<string>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (!confirming) return
    const timer = setTimeout(() => setConfirming(false), 4000)
    return () => clearTimeout(timer)
  }, [confirming])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(undefined)
    try {
      await action()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const deleteFile = () =>
    run(async () => {
      if (!confirming) return setConfirming(true)
      setConfirming(false)
      const deleted = await adminApi.deleteShare(token, report.code)
      setResult(deleted ? 'انحذف الملف ✓' : 'الملف أصلاً مو موجود (انتهى أو انحذف)')
    })
  const dismiss = () =>
    run(async () => {
      await adminApi.dismissReport(token, report.id)
      onChanged()
    })

  const when = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short', calendar: 'gregory' }).format(new Date(report.createdAt))

  return (
    <li className="rounded-3xl border border-line bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="flex flex-wrap items-center gap-2">
            <span dir="ltr" className="rounded-lg border border-field bg-paper px-2 py-0.5 font-mono text-lg font-semibold tracking-widest">{report.code}</span>
            <span className="font-medium">{REASONS[report.reason]}</span>
          </p>
          <p className="text-sm text-muted">{when}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={deleteFile}
            disabled={busy || result !== undefined}
            className={`h-10 rounded-full px-4 text-sm font-medium disabled:opacity-50 ${confirming ? 'bg-bad text-paper' : 'border border-bad text-bad hover:bg-bad-soft'}`}
          >
            {confirming ? 'متأكد؟ احذفه نهائياً' : 'احذف الملف'}
          </button>
          <button type="button" onClick={dismiss} disabled={busy} className="h-10 rounded-full border border-line px-4 text-sm font-medium hover:border-ink disabled:opacity-50">
            تجاهل البلاغ
          </button>
        </div>
      </div>
      {report.details && <p className="mt-3 whitespace-pre-wrap leading-relaxed" dir="auto">{report.details}</p>}
      {report.contact && (
        <p className="mt-2 text-sm text-muted">
          التواصل: <span dir="auto" className="text-ink">{report.contact}</span>
        </p>
      )}
      {result && <p role="status" className="mt-3 text-sm font-medium text-ok">{result} — اضغط "تجاهل البلاغ" لما تخلص.</p>}
      {error && <div className="mt-3"><Alert>{error}</Alert></div>}
    </li>
  )
}
