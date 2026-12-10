import { useEffect, useId, useRef, useState } from 'react'
import { FileName } from './FileName'
import { useI18n } from '../i18n/I18nProvider'
import { ApiError, api, type ShareInfo } from '../lib/api'
import { fromBase64 } from '../lib/base64'
import { decryptMeta, deriveFromPassword, importFileKey, type FileMeta } from '../lib/crypto'
import { downloadDecrypted } from '../lib/transfer'
import { IOS_LARGE_DOWNLOAD_BYTES, formatBytes, formatExpiry, saveBlob } from '../lib/format'
import { isIosDevice } from '../lib/install'
import { CodeInput } from './CodeInput'
import { ClockIcon, EyeIcon, EyeOffIcon, FileIcon, FlagIcon, LockIcon } from './icons'
import { DoneArt } from './illustrations'
import { Alert, PrimaryButton } from './ui'
import { useCaptcha } from './useCaptcha'

type Phase =
  | { kind: 'enter' }
  | { kind: 'lookup' }
  | { kind: 'found'; code: string; info: ShareInfo; meta?: FileMeta }
  | { kind: 'downloading'; code: string; info: ShareInfo; meta?: FileMeta; step: 'downloading' | 'decrypting'; progress?: number }
  | { kind: 'done'; code: string; name: string }

/**
 * Unprotected shares send their encrypted name and key with the lookup, so the name can be shown
 * before anything is downloaded. Protected shares do not (see ShareInfoResponse): the name appears
 * after the download.
 */
async function readName(info: ShareInfo): Promise<FileMeta | undefined> {
  if (info.protected || !info.encMeta || !info.fileKey) return undefined
  try {
    return await decryptMeta(await importFileKey(info.fileKey), info.encMeta)
  } catch {
    return undefined
  }
}

export function DownloadPage({ initialCode }: { initialCode?: string }) {
  const { t, locale, errorText } = useI18n()
  const { withCaptcha, captchaElement } = useCaptcha()
  const [phase, setPhase] = useState<Phase>({ kind: 'enter' })
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string>()
  const [inputKey, setInputKey] = useState(0)
  const [errorKey, setErrorKey] = useState(0)
  const autoLookedUp = useRef(false)
  const passwordId = useId()

  // Deep link (/ABC23): look the code up right away instead of waiting for input
  useEffect(() => {
    if (initialCode && !autoLookedUp.current) {
      autoLookedUp.current = true
      void lookUp(initialCode)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode])

  async function lookUp(code: string) {
    setError(undefined)
    setPhase({ kind: 'lookup' })
    try {
      const info = await withCaptcha((token) => api.info(code, token))
      setPhase({ kind: 'found', code, info, meta: await readName(info) })
    } catch (e) {
      setError(errorText(e))
      setErrorKey((k) => k + 1)
      setPhase({ kind: 'enter' })
    }
  }

  async function download() {
    if (phase.kind !== 'found') return
    const { code, info, meta: knownMeta } = phase
    setError(undefined)
    setPhase({ kind: 'downloading', code, info, meta: knownMeta, step: 'downloading' })
    try {
      let key: CryptoKey | undefined
      let authToken: string | undefined
      if (info.protected) {
        const derived = await deriveFromPassword(password, fromBase64(info.salt ?? ''))
        key = derived.key
        authToken = derived.authToken
      }
      const grant = await withCaptcha((token) => api.download(code, authToken, token))
      key ??= await importFileKey(grant.fileKey ?? '')
      let meta
      try {
        meta = await decryptMeta(key, grant.encMeta ?? '')
      } catch {
        throw new Error('decrypt')
      }
      // Decrypted while it downloads, chunk by chunk (ApiError on network trouble, Error on bad data)
      const plain = await downloadDecrypted(grant.url ?? '', key, info.size ?? 0, (p) =>
        setPhase({ kind: 'downloading', code, info, meta: knownMeta, step: p < 1 ? 'downloading' : 'decrypting', progress: p }),
      )
      saveBlob(plain, meta.name)
      setPhase({ kind: 'done', code, name: meta.name })
    } catch (e) {
      setError(e instanceof ApiError ? errorText(e) : t('decryptFailed'))
      // Wrong password: stay on the file so the user can try again
      setPhase(e instanceof ApiError && e.code === 'WRONG_PASSWORD' ? { kind: 'found', code, info, meta: knownMeta } : { kind: 'enter' })
    }
  }

  function reset() {
    setPassword('')
    setError(undefined)
    setErrorKey(0)
    setInputKey((k) => k + 1)
    setPhase({ kind: 'enter' })
  }

  return (
    <section className="space-y-4">
      {(phase.kind === 'enter' || phase.kind === 'lookup') && (
        <div className="animate-rise rounded-3xl border border-line bg-card px-4 pb-7 pt-6 text-center">
          <h2 className="mb-5 text-lg font-bold">{t('enterCode')}</h2>
          <CodeInput key={inputKey} initialCode={initialCode} errorKey={errorKey} disabled={phase.kind === 'lookup'} onComplete={lookUp} />
          <p className="mt-4 h-5 text-sm text-muted" aria-live="polite">
            {phase.kind === 'lookup' ? t('lookingUp') : ''}
          </p>
        </div>
      )}

      {(phase.kind === 'found' || phase.kind === 'downloading') && (
        <div className="animate-print rounded-3xl border border-line bg-card">
          <div className="flex items-center gap-3 p-5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent-soft">
              <FileIcon size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold" dir="auto">
                {phase.meta?.name ?? (phase.info.protected ? t('protectedTitle') : t('fileReady'))}
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted">
                <bdi dir="ltr">{formatBytes(phase.info.size ?? 0, locale)}</bdi>
                {phase.info.expiresAt && (
                  <span className="flex items-center gap-1">
                    <ClockIcon size={14} />
                    {formatExpiry(phase.info.expiresAt, locale)}
                  </span>
                )}
              </span>
            </span>
          </div>
          <div className="border-t border-line" />
          <div className="space-y-3 p-5">
            {phase.info.protected && (
              <div className="relative">
                <label htmlFor={passwordId} className="mb-2 flex items-center gap-1.5 text-sm font-medium">
                  <LockIcon size={15} />
                  {t('protectedFile')}
                </label>
                <input
                  id={passwordId}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  autoFocus
                  autoComplete="off"
                  aria-label={t('password')}
                  placeholder={t('password')}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && password && download()}
                  className="h-12 w-full rounded-2xl border border-field bg-paper pe-12 ps-4 outline-none placeholder:text-muted focus:border-ink"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                  className="absolute bottom-1 end-1 grid size-10 place-items-center rounded-xl text-muted hover:text-ink"
                >
                  {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                </button>
              </div>
            )}
            {isIosDevice() && (phase.info.size ?? 0) > IOS_LARGE_DOWNLOAD_BYTES && (
              <p role="note" className="rounded-2xl border border-line bg-paper p-3 text-sm leading-relaxed text-muted">
                {t('iosLargeWarning')}
              </p>
            )}
            <PrimaryButton
              onClick={download}
              disabled={phase.kind === 'downloading' || (phase.info.protected && !password)}
              busyLabel={phase.kind === 'downloading' ? t(phase.step) : undefined}
              progress={phase.kind === 'downloading' ? 0.05 + (phase.progress ?? 0) * 0.9 : undefined}
            >
              {t('download')}
            </PrimaryButton>
            <p className="text-center text-xs text-muted">{t('usesDownload')}</p>
            <ReportLink code={phase.code} />
          </div>
        </div>
      )}

      {phase.kind === 'done' && (
        <div className="animate-rise flex flex-col items-center rounded-3xl border border-line bg-card px-6 py-8 text-center">
          <DoneArt />
          <p className="mt-4 font-bold">{t('downloaded')}</p>
          <p className="mt-1 flex max-w-full justify-center text-sm text-muted"><FileName name={phase.name} /></p>
          <div className="mt-4"><ReportLink code={phase.code} /></div>
        </div>
      )}

      {captchaElement}
      {error && <Alert>{error}</Alert>}

      {phase.kind !== 'enter' && phase.kind !== 'lookup' && (
        <button type="button" onClick={reset} className="h-12 w-full rounded-2xl border border-line font-medium hover:border-ink hover:bg-card">
          {t('receiveAnother')}
        </button>
      )}
    </section>
  )
}

/** Small and quiet: most files are fine, but a bad one must be easy to report. */
function ReportLink({ code }: { code: string }) {
  const { t } = useI18n()
  return (
    <a href={`/report?code=${encodeURIComponent(code)}`} className="flex items-center justify-center gap-1.5 text-xs text-muted underline-offset-4 hover:text-ink hover:underline">
      <FlagIcon size={14} />
      {t('reportThisFile')}
    </a>
  )
}
