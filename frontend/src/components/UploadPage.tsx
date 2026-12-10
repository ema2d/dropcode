import { useEffect, useId, useRef, useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import type { Key } from '../i18n/strings'
import { api, type CompleteShareResponse } from '../lib/api'
import { toBase64 } from '../lib/base64'
import { encryptedSize } from '../lib/chunked'
import { deriveFromPassword, encryptMeta, generateFileKey, randomSalt } from '../lib/crypto'
import { LARGE_FILE_BYTES, MAX_FILE_BYTES, VERY_LARGE_FILE_BYTES, formatBytes, maxLifetimeMs } from '../lib/format'
import { uploadEncrypted } from '../lib/transfer'
import { addMyFile } from '../lib/my-files'
import { toWesternDigits } from '../lib/text'
import { ClockIcon, CloseIcon, EyeIcon, EyeOffIcon, FileIcon, LockIcon, MinusIcon, PlusIcon, RepeatIcon, UnlockIcon } from './icons'
import { FileName } from './FileName'
import { HeroCircle } from './HeroCircle'
import { ShareResult } from './ShareResult'
import { Alert, PrimaryButton } from './ui'
import { useCaptcha } from './useCaptcha'

/** Same range the server accepts. */
export const MIN_DOWNLOADS = 1
export const MAX_DOWNLOADS = 30
const EXPIRY_OPTIONS: ReadonlyArray<{ value: string; label: Key; ms: number }> = [
  { value: '15m', label: 'expiry15m', ms: 15 * 60 * 1000 },
  { value: '1h', label: 'expiry1h', ms: 60 * 60 * 1000 },
  { value: '3h', label: 'expiry3h', ms: 3 * 60 * 60 * 1000 },
  { value: '24h', label: 'expiry24h', ms: 24 * 60 * 60 * 1000 },
  { value: '7d', label: 'expiry7d', ms: 7 * 24 * 60 * 60 * 1000 },
]

type Phase =
  | { kind: 'pick' }
  | { kind: 'working'; step: 'encrypting' | 'uploading' | 'finishing'; progress: number }
  | { kind: 'done'; result: CompleteShareResponse }

const chip =
  'flex h-10 items-center gap-1.5 rounded-full border border-line bg-card ps-3 pe-2 text-sm text-ink hover:border-ink focus-within:border-ink'

export function UploadPage({ sharedFile }: { sharedFile: File | null }) {
  const { t, locale, errorText } = useI18n()
  const { withCaptcha, captchaElement } = useCaptcha()
  const [file, setFile] = useState<File | null>(null)
  const [downloads, setDownloads] = useState<number>(1)
  const [expiry, setExpiry] = useState('15m')
  const [usePassword, setUsePassword] = useState(false)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [phase, setPhase] = useState<Phase>({ kind: 'pick' })
  const [error, setError] = useState<string>()
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const passwordId = useId()

  useEffect(() => {
    if (sharedFile) choose(sharedFile)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedFile])

  function choose(selected: File | undefined | null) {
    setError(undefined)
    if (!selected) return
    if (selected.size === 0) return setError(t('emptyFile'))
    if (encryptedSize(selected.size) > MAX_FILE_BYTES) return setError(t('fileTooBig'))
    setFile(selected)
    // Bigger files may be kept for a shorter time (the server checks the same tiers): pick the longest allowed
    const limit = maxLifetimeMs(encryptedSize(selected.size))
    const current = EXPIRY_OPTIONS.find((o) => o.value === expiry)
    if (current && current.ms > limit) setExpiry([...EXPIRY_OPTIONS].reverse().find((o) => o.ms <= limit)!.value)
  }


  async function send() {
    if (!file) return
    setError(undefined)
    try {
      setPhase({ kind: 'working', step: 'encrypting', progress: 0.05 })
      const isProtected = usePassword && password.length > 0
      let key: CryptoKey
      let keyFields: { authToken?: string; salt?: string; fileKey?: string }
      if (isProtected) {
        const salt = randomSalt()
        const derived = await deriveFromPassword(password, salt)
        key = derived.key
        keyFields = { authToken: derived.authToken, salt: toBase64(salt) }
      } else {
        const generated = await generateFileKey()
        key = generated.key
        keyFields = { fileKey: generated.fileKey }
      }
      const encMeta = await encryptMeta(key, { name: file.name, type: file.type })

      const created = await api.createShare({
        size: encryptedSize(file.size),
        downloads,
        expiry,
        protected: isProtected,
        encMeta,
        ...keyFields,
      })

      // Encrypted chunk by chunk while it uploads: large files are never held in memory whole
      setPhase({ kind: 'working', step: 'uploading', progress: 0.1 })
      await uploadEncrypted(created.upload, key, file, (p) =>
        setPhase({ kind: 'working', step: 'uploading', progress: 0.1 + p * 0.85 }),
      )

      setPhase({ kind: 'working', step: 'finishing', progress: 0.97 })
      const result = await withCaptcha((token) => api.complete(created.code, token))
      addMyFile({
        code: result.code,
        ownerToken: created.ownerToken,
        name: file.name,
        size: file.size,
        protected: isProtected,
        createdAt: Date.now(),
        expiresAt: result.expiresAt,
      })
      setPhase({ kind: 'done', result })
    } catch (e) {
      setError(errorText(e))
      setPhase({ kind: 'pick' })
    }
  }

  function reset() {
    setFile(null)
    setPassword('')
    setUsePassword(false)
    setError(undefined)
    setPhase({ kind: 'pick' })
  }

  if (phase.kind === 'done') return <ShareResult result={phase.result} onReset={reset} />

  const working = phase.kind === 'working'
  const encrypted = file === null ? 0 : encryptedSize(file.size)
  const isLarge = encrypted > LARGE_FILE_BYTES
  const lifetimeLimit = maxLifetimeMs(encrypted)

  return (
    <section className="animate-rise space-y-4">
      {file ? (
        <div className="flex items-center gap-3 rounded-3xl border border-line bg-card p-3 pe-2">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent-soft text-ink">
            <FileIcon size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <FileName name={file.name} className="font-medium" />
            <span className="block text-sm text-muted"><bdi dir="ltr">{formatBytes(file.size, locale)}</bdi></span>
          </span>
          <button
            type="button"
            onClick={() => setFile(null)}
            disabled={working}
            aria-label={t('removeFile')}
            className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink"
          >
            <CloseIcon size={18} />
          </button>
        </div>
      ) : (
        <HeroCircle
          direction="up"
          hint={t('heroHint')}
          onClick={() => fileInput.current?.click()}
          onFiles={(files) => choose(files[0])}
          dragging={dragging}
          onDragState={setDragging}
        />
      )}
      <input ref={fileInput} type="file" className="hidden" data-testid="file-input" onChange={(e) => choose(e.target.files?.[0])} />

      {/* options and the main button appear once there is a file to send */}
      {file && (
        <div className="animate-rise space-y-4">
        <div className="flex flex-wrap justify-center gap-2">
          <DownloadsCounter value={downloads} onChange={setDownloads} disabled={working} />
          <label className={chip}>
            <ClockIcon size={16} className="text-muted" />
            <select
              aria-label={t('expiry')}
              value={expiry}
              disabled={working}
              onChange={(e) => setExpiry(e.target.value)}
              className="cursor-pointer appearance-none bg-transparent pe-1 outline-none"
            >
              {EXPIRY_OPTIONS.filter((o) => o.ms <= lifetimeLimit).map((o) => (
                <option key={o.value} value={o.value}>{t(o.label)}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            aria-pressed={usePassword}
            aria-label={t('passwordToggle')}
            disabled={working}
            onClick={() => setUsePassword((v) => !v)}
            className={`${chip} pe-3 ${usePassword ? 'border-ink bg-ink text-paper hover:border-ink' : ''}`}
          >
            {usePassword ? <LockIcon size={16} /> : <UnlockIcon size={16} className="text-muted" />}
            {usePassword ? t('passwordOn') : t('passwordOff')}
          </button>
        </div>

        {isLarge && (
          <p className="text-center text-sm text-muted">{t(encrypted > VERY_LARGE_FILE_BYTES ? 'veryLargeFileHint' : 'largeFileHint')}</p>
        )}

        {usePassword && (
          <div className="animate-rise relative">
            <label htmlFor={passwordId} className="sr-only">{t('password')}</label>
            <input
              id={passwordId}
              type={showPassword ? 'text' : 'password'}
              value={password}
              autoFocus
              autoComplete="new-password"
              placeholder={t('password')}
              disabled={working}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 w-full rounded-2xl border border-field bg-card pe-12 ps-4 outline-none placeholder:text-muted focus:border-ink"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? t('hidePassword') : t('showPassword')}
              className="absolute end-1 top-1 grid size-10 place-items-center rounded-xl text-muted hover:text-ink"
            >
              {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
            </button>
          </div>
        )}

        <PrimaryButton
          onClick={send}
          disabled={!file || working || (usePassword && !password)}
          busyLabel={working ? t(phase.step) : undefined}
          progress={working ? phase.progress : undefined}
        >
          {t('getCode')}
        </PrimaryButton>
        </div>
      )}

      {captchaElement}
      {error && <Alert>{error}</Alert>}

    </section>
  )
}

/**
 * How many times the file may be downloaded: − and + buttons, or type a number. Arabic digits
 * (٣) are accepted and shown as 3; anything outside 1–30 snaps back into range when you leave the field.
 */
function DownloadsCounter({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled: boolean }) {
  const { t } = useI18n()
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])

  const clamp = (n: number) => Math.min(MAX_DOWNLOADS, Math.max(MIN_DOWNLOADS, n))
  const step = 'grid size-8 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent'

  function commit() {
    const n = clamp(text === '' ? value : Number(text))
    onChange(n)
    setText(String(n))
  }

  return (
    <div role="group" aria-label={t('downloads')} className={`${chip} gap-1 pe-1`}>
      <RepeatIcon size={16} className="text-muted" />
      <span className="pe-1">{t('downloadsShort')}</span>
      <button type="button" className={step} aria-label={t('downloadsFewer')} disabled={disabled || value <= MIN_DOWNLOADS} onClick={() => onChange(clamp(value - 1))}>
        <MinusIcon size={15} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        dir="ltr"
        aria-label={t('downloads')}
        value={text}
        disabled={disabled}
        onChange={(e) => {
          const digits = toWesternDigits(e.target.value).slice(0, 2)
          setText(digits)
          const n = Number(digits)
          if (digits !== '' && n >= MIN_DOWNLOADS && n <= MAX_DOWNLOADS) onChange(n)
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          if (e.key === 'ArrowUp') { e.preventDefault(); onChange(clamp(value + 1)) }
          if (e.key === 'ArrowDown') { e.preventDefault(); onChange(clamp(value - 1)) }
        }}
        className="w-8 bg-transparent text-center font-semibold tabular-nums outline-none"
      />
      <button type="button" className={step} aria-label={t('downloadsMore')} disabled={disabled || value >= MAX_DOWNLOADS} onClick={() => onChange(clamp(value + 1))}>
        <PlusIcon size={15} />
      </button>
    </div>
  )
}
