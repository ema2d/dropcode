import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import type { Key } from '../i18n/strings'
import { api, uploadToStorage, type CompleteShareResponse } from '../lib/api'
import { toBase64 } from '../lib/base64'
import { ENCRYPTION_OVERHEAD, deriveFromPassword, encryptBytes, encryptMeta, generateFileKey, randomSalt } from '../lib/crypto'
import { MAX_FILE_BYTES, formatBytes } from '../lib/format'
import { CloseIcon, EyeIcon, EyeOffIcon, FileIcon, LockIcon, UnlockIcon } from './icons'
import { DropArt } from './illustrations'
import { ShareTicket } from './ShareTicket'
import { Alert, PrimaryButton } from './ui'
import { useCaptcha } from './useCaptcha'

const DOWNLOAD_OPTIONS = [1, 3, 5, 10] as const
const EXPIRY_OPTIONS: ReadonlyArray<{ value: string; label: Key }> = [
  { value: '15m', label: 'expiry15m' },
  { value: '1h', label: 'expiry1h' },
  { value: '24h', label: 'expiry24h' },
  { value: '7d', label: 'expiry7d' },
]

type Phase =
  | { kind: 'pick' }
  | { kind: 'working'; step: 'encrypting' | 'uploading' | 'finishing'; progress: number }
  | { kind: 'done'; result: CompleteShareResponse }

/** A choosable word inside the options sentence: bold, with a dashed underline that firms up on hover. */
const word =
  'cursor-pointer appearance-none rounded-sm border-b-2 border-dashed border-field bg-transparent px-0.5 font-bold text-ink outline-offset-2 hover:border-ink disabled:cursor-not-allowed'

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
    if (selected.size + ENCRYPTION_OVERHEAD > MAX_FILE_BYTES) return setError(t('fileTooBig'))
    setFile(selected)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    choose(e.dataTransfer.files[0])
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
      const encrypted = await encryptBytes(key, await file.arrayBuffer())
      const encMeta = await encryptMeta(key, { name: file.name, type: file.type })

      const created = await api.createShare({
        size: encrypted.length,
        downloads,
        expiry,
        protected: isProtected,
        encMeta,
        ...keyFields,
      })

      setPhase({ kind: 'working', step: 'uploading', progress: 0.1 })
      await uploadToStorage(created.upload, encrypted, (p) =>
        setPhase({ kind: 'working', step: 'uploading', progress: 0.1 + p * 0.85 }),
      )

      setPhase({ kind: 'working', step: 'finishing', progress: 0.97 })
      const result = await withCaptcha((token) => api.complete(created.code, token))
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

  if (phase.kind === 'done') return <ShareTicket result={phase.result} onReset={reset} />

  const working = phase.kind === 'working'

  return (
    <section className="animate-rise space-y-4">
      {file ? (
        <div className="flex items-center gap-3 rounded-3xl border border-line bg-card p-3 pe-2">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent-soft text-ink">
            <FileIcon size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium" dir="auto">{file.name}</span>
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
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`group flex w-full items-center gap-5 rounded-3xl border-[1.5px] border-dashed px-5 py-6 text-start lg:py-8 ${
            dragging ? 'border-accent bg-accent-soft/60' : 'border-dash bg-card hover:border-ink'
          }`}
        >
          <span className="shrink-0 transition-transform duration-300 group-hover:translate-y-1">
            <DropArt active={dragging} />
          </span>
          <span>
            <span className="block text-[1.1rem] font-bold">{t('dropTitle')}</span>
            <span className="mt-1 block text-sm leading-relaxed text-muted">{t('dropHint')}</span>
          </span>
        </button>
      )}
      <input ref={fileInput} type="file" className="hidden" data-testid="file-input" onChange={(e) => choose(e.target.files?.[0])} />

      {/* The options read as one sentence; each underlined word is a choice */}
      <p className="text-[1.05rem] leading-[2.4] text-muted">
        {t('sentenceDownloads')}{' '}
        <select
          aria-label={t('downloads')}
          value={downloads}
          disabled={working}
          onChange={(e) => setDownloads(Number(e.target.value))}
          className={word}
        >
          {DOWNLOAD_OPTIONS.map((n) => (
            <option key={n} value={n}>{t(`times${n}` as Key)}</option>
          ))}
        </select>{' '}
        {t('sentenceExpiry')}{' '}
        {/* keep each choice glued to its punctuation so a line never starts with "،" or "." */}
        <span className="whitespace-nowrap">
          <select aria-label={t('expiry')} value={expiry} disabled={working} onChange={(e) => setExpiry(e.target.value)} className={word}>
            {EXPIRY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{t(o.label)}</option>
            ))}
          </select>
          {locale.startsWith('ar') ? '،' : ','}
        </span>{' '}
        <span className="whitespace-nowrap">
          <button
            type="button"
            aria-pressed={usePassword}
            aria-label={t('passwordToggle')}
            disabled={working}
            onClick={() => setUsePassword((v) => !v)}
            className={`${word} inline-flex items-center gap-1 align-baseline`}
          >
            {usePassword ? <LockIcon size={16} className="text-accent" /> : <UnlockIcon size={16} />}
            {usePassword ? t('withPassword') : t('withoutPassword')}
          </button>
          .
        </span>
      </p>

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

      {captchaElement}
      {error && <Alert>{error}</Alert>}

      <PrimaryButton
        onClick={send}
        disabled={!file || working || (usePassword && !password)}
        busyLabel={working ? t(phase.step) : undefined}
        progress={working ? phase.progress : undefined}
      >
        {t('getCode')}
      </PrimaryButton>
    </section>
  )
}
