import { useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import type { CompleteShareResponse } from '../lib/api'
import { formatExpiry } from '../lib/format'
import { CheckIcon, ClockIcon, CopyIcon, LinkIcon, QrIcon, RepeatIcon, ShareIcon } from './icons'
import { DoneArt } from './illustrations'
import { QrCode } from './QrCode'

/** After sending: the code in a plain field with a copy button, then the other ways to pass it on. */
export function ShareResult({ result, onReset }: { result: CompleteShareResponse; onReset: () => void }) {
  const { t, locale } = useI18n()
  const [copied, setCopied] = useState<'code' | 'link'>()
  const [showQr, setShowQr] = useState(false)
  const link = `${window.location.origin}/${result.code}`
  const canShare = typeof navigator.share === 'function'
  const left = result.downloadsLeft

  async function copy(text: string, what: 'code' | 'link') {
    await navigator.clipboard.writeText(text)
    setCopied(what)
    setTimeout(() => setCopied(undefined), 1800)
  }

  const action =
    'flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-card text-sm font-medium hover:border-ink'

  return (
    <section className="animate-rise text-center">
      <div className="flex justify-center">
        <DoneArt size={52} />
      </div>
      <p className="mt-4 text-muted">{t('yourCode')}</p>

      <div className="mt-3 flex h-20 items-center gap-2 rounded-2xl border border-field bg-card ps-5 pe-2">
        <span dir="ltr" data-testid="share-code" className="flex-1 text-center font-mono text-[2.2rem] font-semibold tracking-[0.3em] sm:text-[2.6rem]">
          {result.code}
        </span>
        <button
          type="button"
          onClick={() => copy(result.code, 'code')}
          aria-label={copied === 'code' ? t('copied') : t('copyCode')}
          className="grid size-14 shrink-0 place-items-center rounded-xl text-muted hover:bg-sunk hover:text-ink"
        >
          {copied === 'code' ? <CheckIcon size={22} className="animate-stamp text-ok" /> : <CopyIcon size={22} />}
        </button>
      </div>

      <p className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm text-muted">
        <span className="flex items-center gap-1.5">
          <ClockIcon size={15} />
          {t('expiresLabel')} {formatExpiry(result.expiresAt, locale)}
        </span>
        <span className="flex items-center gap-1.5">
          <RepeatIcon size={15} />
          {left === 1 ? t('downloadsLeftOne') : t('downloadsLeft').replace('{n}', new Intl.NumberFormat(locale).format(left))}
        </span>
      </p>

      <div className="mt-6 flex gap-2">
        <button type="button" className={action} onClick={() => copy(link, 'link')}>
          {copied === 'link' ? <CheckIcon size={18} className="animate-stamp text-ok" /> : <LinkIcon size={18} />}
          {copied === 'link' ? t('copied') : t('copyLink')}
        </button>
        <button type="button" className={`${action} ${showQr ? 'border-ink' : ''}`} aria-expanded={showQr} onClick={() => setShowQr((v) => !v)}>
          <QrIcon size={18} />
          {t('showQr')}
        </button>
        {canShare && (
          <button type="button" className={action} onClick={() => navigator.share({ url: link }).catch(() => undefined)}>
            <ShareIcon size={18} />
            {t('share')}
          </button>
        )}
      </div>

      {showQr && (
        <div className="animate-rise mt-4 flex justify-center">
          <div className="rounded-2xl border border-line bg-white p-3">
            <QrCode value={link} alt={t('qrAlt')} />
          </div>
        </div>
      )}

      <button type="button" onClick={onReset} className="mt-4 h-12 w-full rounded-2xl text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
        {t('sendAnother')}
      </button>
    </section>
  )
}
