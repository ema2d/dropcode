import { useId, useState, type FormEvent } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import type { Key } from '../i18n/strings'
import { api, type ReportReason } from '../lib/api'
import { CODE_LENGTH, cleanCodeInput, isValidCode } from '../lib/share-code'
import { FlagIcon } from './icons'
import { DoneArt } from './illustrations'
import { BackHome } from './LegalPage'
import { Alert, PrimaryButton } from './ui'

const REASONS: ReadonlyArray<{ value: ReportReason; label: Key }> = [
  { value: 'ILLEGAL', label: 'reasonILLEGAL' },
  { value: 'MALWARE', label: 'reasonMALWARE' },
  { value: 'SCAM', label: 'reasonSCAM' },
  { value: 'COPYRIGHT', label: 'reasonCOPYRIGHT' },
  { value: 'OTHER', label: 'reasonOTHER' },
]

const field = 'w-full rounded-2xl border border-field bg-card px-4 outline-none placeholder:text-muted focus:border-ink'

/** "Report a file": stored for review. It never deletes the file by itself. */
export function ReportPage({ initialCode }: { initialCode?: string }) {
  const { t, errorText } = useI18n()
  const [code, setCode] = useState(() => cleanCodeInput(initialCode ?? '').slice(0, CODE_LENGTH))
  const [reason, setReason] = useState<ReportReason>()
  const [details, setDetails] = useState('')
  const [contact, setContact] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string>()
  const ids = { code: useId(), details: useId(), contact: useId(), contactHint: useId(), reason: useId() }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!isValidCode(code)) return setError(t('reportInvalidCode'))
    if (!reason) return
    setError(undefined)
    setSending(true)
    try {
      await api.report({ code, reason, details: details.trim() || undefined, contact: contact.trim() || undefined })
      setSent(true)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <div className="animate-rise mx-auto w-full max-w-lg px-5 pb-20 pt-8 md:pt-12">
        <BackHome />
        <div role="status" className="mt-6 flex flex-col items-center rounded-3xl border border-line bg-card px-6 py-10 text-center">
          <DoneArt />
          <p className="mt-4 text-xl font-bold">{t('reportThanks')}</p>
          <p className="mt-1 text-muted">{t('reportThanksText')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="animate-rise mx-auto w-full max-w-lg px-5 pb-20 pt-8 md:pt-12">
      <BackHome />
      <h1 className="mt-6 flex items-center gap-3 text-3xl font-bold md:text-4xl">
        <span className="grid size-11 place-items-center rounded-2xl bg-accent-soft text-ink"><FlagIcon size={22} /></span>
        {t('reportTitle')}
      </h1>
      <p className="mt-4 leading-relaxed text-muted">{t('reportIntro')}</p>

      <form onSubmit={submit} className="mt-8 space-y-6" noValidate>
        <div>
          <label htmlFor={ids.code} className="mb-2 block font-medium">{t('reportCode')}</label>
          <input
            id={ids.code}
            value={code}
            onChange={(e) => setCode(cleanCodeInput(e.target.value).slice(0, CODE_LENGTH))}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            dir="ltr"
            placeholder="ABC23"
            className={`${field} h-14 text-center font-mono text-2xl font-semibold tracking-[0.3em]`}
          />
        </div>

        <fieldset>
          <legend id={ids.reason} className="mb-2 font-medium">{t('reportReason')}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {REASONS.map((r) => (
              <label
                key={r.value}
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-2 text-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${
                  reason === r.value ? 'border-ink bg-ink text-paper' : 'border-line bg-card hover:border-ink'
                }`}
              >
                <input
                  type="radio"
                  name="reason"
                  value={r.value}
                  checked={reason === r.value}
                  onChange={() => setReason(r.value)}
                  className="sr-only"
                />
                <span
                  aria-hidden
                  className={`size-4 shrink-0 rounded-full border-2 ${reason === r.value ? 'border-paper bg-accent' : 'border-field'}`}
                />
                {t(r.label)}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor={ids.details} className="mb-2 block font-medium">{t('reportDetails')}</label>
          <textarea
            id={ids.details}
            value={details}
            maxLength={1000}
            rows={4}
            dir="auto"
            onChange={(e) => setDetails(e.target.value)}
            className={`${field} resize-y py-3 leading-relaxed`}
          />
        </div>

        <div>
          <label htmlFor={ids.contact} className="mb-2 block font-medium">{t('reportContact')}</label>
          <input
            id={ids.contact}
            value={contact}
            maxLength={200}
            dir="auto"
            autoComplete="email"
            aria-describedby={ids.contactHint}
            onChange={(e) => setContact(e.target.value)}
            className={`${field} h-12`}
          />
          <p id={ids.contactHint} className="mt-2 text-sm text-muted">{t('reportContactHint')}</p>
        </div>

        {error && <Alert>{error}</Alert>}

        <PrimaryButton type="submit" disabled={!reason || code.length !== CODE_LENGTH || sending} busyLabel={sending ? t('reportSending') : undefined}>
          {t('reportSend')}
        </PrimaryButton>
      </form>
    </div>
  )
}
