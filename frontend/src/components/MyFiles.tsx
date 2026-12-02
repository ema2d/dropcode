import { useCallback, useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { ApiError, api, type OwnerStatus } from '../lib/api'
import { formatBytes, formatExpiry } from '../lib/format'
import { removeMyFile, useMyFiles, type MyFile } from '../lib/my-files'
import { CheckIcon, ClockIcon, CloseIcon, CopyIcon, FileIcon, LinkIcon, LockIcon, RepeatIcon } from './icons'

type Live = { kind: 'loading' } | { kind: 'ok'; status: OwnerStatus } | { kind: 'ended' } | { kind: 'error' }

/** The shares sent from this device, with their live status and a way to delete them early. */
export function MyFiles() {
  const { t } = useI18n()
  const files = useMyFiles()
  if (files.length === 0) return null

  return (
    <section id="my-files" aria-labelledby="my-files-title" className="scroll-mt-4 border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-16 md:px-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="my-files-title" className="text-3xl font-bold">{t('myFilesTitle')}</h2>
          <p className="flex items-center gap-2 text-sm text-muted">
            <LockIcon size={15} />
            {t('myFilesNote')}
          </p>
        </div>
        <ul className="mt-8 grid gap-3 md:grid-cols-2">
          {files.map((file) => (
            <MyFileRow key={file.code} file={file} />
          ))}
        </ul>
      </div>
    </section>
  )
}

function MyFileRow({ file }: { file: MyFile }) {
  const { t, locale, errorText } = useI18n()
  const [live, setLive] = useState<Live>({ kind: 'loading' })
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [copied, setCopied] = useState<'code' | 'link'>()
  const confirmTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const refresh = useCallback(async () => {
    try {
      setLive({ kind: 'ok', status: await api.ownerStatus(file.code, file.ownerToken) })
    } catch (e) {
      setLive(e instanceof ApiError && e.status === 404 ? { kind: 'ended' } : { kind: 'error' })
    }
  }, [file.code, file.ownerToken])

  useEffect(() => {
    void refresh()
    // Downloads may happen while the page is open: check again when the tab gets focus back
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      clearTimeout(confirmTimer.current)
    }
  }, [refresh])

  async function copy(text: string, what: 'code' | 'link') {
    await navigator.clipboard.writeText(text)
    setCopied(what)
    setTimeout(() => setCopied(undefined), 1600)
  }

  async function onDelete() {
    if (!confirming) {
      // Two steps: the first press asks, the second one deletes (for 4 seconds)
      setConfirming(true)
      confirmTimer.current = setTimeout(() => setConfirming(false), 4000)
      return
    }
    clearTimeout(confirmTimer.current)
    setDeleting(true)
    try {
      await api.deleteShare(file.code, file.ownerToken)
      removeMyFile(file.code)
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        removeMyFile(file.code) // already gone
      } else {
        setDeleting(false)
        setConfirming(false)
        setLive({ kind: 'error' })
      }
    }
  }

  const ended = live.kind === 'ended'
  const link = `${window.location.origin}/${file.code}`
  const iconButton = 'grid size-9 place-items-center rounded-xl text-muted hover:bg-sunk hover:text-ink'

  return (
    <li className={`animate-rise rounded-3xl border border-line bg-paper p-4 ${ended ? 'opacity-70' : ''}`}>
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-soft">
          {file.protected ? <LockIcon size={20} /> : <FileIcon size={20} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold" dir="auto">{file.name}</p>
          <p className="mt-0.5 text-sm text-muted">
            <bdi dir="ltr">{formatBytes(file.size, locale)}</bdi>
          </p>
        </div>
        {!ended && (
          <span dir="ltr" className="rounded-xl border border-field bg-card px-2.5 py-1 font-mono text-lg font-semibold tracking-[0.15em]">
            {file.code}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
        {live.kind === 'loading' && <span className="animate-pulse-soft">{t('checking')}</span>}
        {live.kind === 'ended' && <span>{t('myFilesEnded')}</span>}
        {live.kind === 'ok' && live.status.status === 'PENDING' && <span>{t('pendingUpload')}</span>}
        {live.kind === 'ok' && live.status.status === 'READY' && (
          <>
            <span className="flex items-center gap-1.5">
              <ClockIcon size={14} />
              {t('expiresLabel')} {formatExpiry(live.status.expiresAt, locale)}
            </span>
            <span className="flex items-center gap-1.5">
              <RepeatIcon size={14} />
              {live.status.downloadsLeft === 1
                ? t('downloadsLeftOne')
                : t('downloadsLeft').replace('{n}', new Intl.NumberFormat(locale).format(live.status.downloadsLeft))}
            </span>
          </>
        )}
        {live.kind === 'error' && <span className="text-bad">{errorText(null)}</span>}
      </div>

      <div className="mt-3 flex items-center gap-1 border-t border-line pt-3">
        {ended ? (
          <button type="button" onClick={() => removeMyFile(file.code)} className="flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted hover:bg-sunk hover:text-ink">
            <CloseIcon size={16} />
            {t('myFilesRemove')}
          </button>
        ) : (
          <>
            <button type="button" className={iconButton} onClick={() => copy(file.code, 'code')} aria-label={copied === 'code' ? t('copied') : t('copyCode')}>
              {copied === 'code' ? <CheckIcon size={17} className="text-ok" /> : <CopyIcon size={17} />}
            </button>
            <button type="button" className={iconButton} onClick={() => copy(link, 'link')} aria-label={copied === 'link' ? t('copied') : t('copyLink')}>
              {copied === 'link' ? <CheckIcon size={17} className="text-ok" /> : <LinkIcon size={17} />}
            </button>
            <button
              type="button"
              onClick={onDelete}
              disabled={deleting}
              className={`ms-auto h-9 rounded-xl px-3 text-sm font-medium ${
                confirming ? 'bg-bad text-card hover:opacity-90' : 'text-bad hover:bg-bad-soft'
              }`}
            >
              {deleting ? t('deleting') : confirming ? t('deleteConfirm') : t('deleteNow')}
            </button>
          </>
        )}
      </div>
    </li>
  )
}
