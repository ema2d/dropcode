import { useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import type { CompleteShareResponse } from '../lib/api'
import { formatDateTime } from '../lib/format'
import { CheckIcon, ClockIcon, CopyIcon, LinkIcon, QrIcon, RepeatIcon, ShareIcon } from './icons'
import { QrCode } from './QrCode'

/** The result: a ticket with the code, torn line, and the ways to pass it on. */
export function ShareTicket({ result, onReset }: { result: CompleteShareResponse; onReset: () => void }) {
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
    'flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-medium text-muted hover:bg-paper hover:text-ink'

  return (
    <section className="space-y-4">
      <div className="animate-print rounded-3xl border border-line bg-card">
        <div className="px-5 pb-6 pt-6 text-center">
          <p className="text-sm text-muted">{t('yourCode')}</p>
          <p dir="ltr" data-testid="share-code" aria-label={result.code.split('').join(' ')} className="mx-auto mt-3 flex w-full max-w-[18.5rem] justify-center gap-2 lg:max-w-[21rem] lg:gap-2.5">
            {result.code.split('').map((ch, i) => (
              <span
                key={i}
                aria-hidden
                className={`animate-stamp grid aspect-[4/5] w-full min-w-0 max-w-14 flex-1 lg:max-w-16 place-items-center rounded-xl border font-mono text-[clamp(1.5rem,7vw,2rem)] font-semibold ${
                  i === result.code.length - 1 ? 'border-accent bg-accent' : 'border-line bg-paper'
                }`}
                style={{ animationDelay: `${220 + i * 70}ms` }}
              >
                {ch}
              </span>
            ))}
          </p>
          <p className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-muted">
            <span className="flex items-center gap-1.5">
              <ClockIcon size={15} />
              {t('expiresAt').replace('{time}', formatDateTime(result.expiresAt, locale))}
            </span>
            <span className="flex items-center gap-1.5">
              <RepeatIcon size={15} />
              {left === 1 ? t('downloadsLeftOne') : t('downloadsLeft').replace('{n}', new Intl.NumberFormat(locale).format(left))}
            </span>
          </p>
        </div>

        <div className="perforation" />

        <div className={`grid gap-1 p-2 ${canShare ? 'grid-cols-4' : 'grid-cols-3'}`}>
          <button type="button" className={action} onClick={() => copy(result.code, 'code')}>
            {copied === 'code' ? <CheckIcon className="animate-stamp text-ok" /> : <CopyIcon />}
            {copied === 'code' ? t('copied') : t('copyCode')}
          </button>
          <button type="button" className={action} onClick={() => copy(link, 'link')}>
            {copied === 'link' ? <CheckIcon className="animate-stamp text-ok" /> : <LinkIcon />}
            {copied === 'link' ? t('copied') : t('copyLink')}
          </button>
          <button type="button" className={`${action} ${showQr ? 'bg-paper text-ink' : ''}`} aria-expanded={showQr} onClick={() => setShowQr((v) => !v)}>
            <QrIcon />
            {t('showQr')}
          </button>
          {canShare && (
            <button type="button" className={action} onClick={() => navigator.share({ url: link }).catch(() => undefined)}>
              <ShareIcon />
              {t('share')}
            </button>
          )}
        </div>

        {showQr && (
          <div className="animate-rise flex justify-center pb-6">
            <div className="rounded-2xl bg-white p-3">
              <QrCode value={link} alt={t('qrAlt')} />
            </div>
          </div>
        )}
      </div>

      <button type="button" onClick={onReset} className="h-12 w-full rounded-2xl border border-line font-medium text-ink hover:border-ink hover:bg-card">
        {t('sendAnother')}
      </button>
    </section>
  )
}
