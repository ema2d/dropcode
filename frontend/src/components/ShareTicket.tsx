import { useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import type { CompleteShareResponse } from '../lib/api'
import { formatExpiry } from '../lib/format'
import { FlapCode } from './Flap'
import { CheckIcon, ClockIcon, CopyIcon, LinkIcon, RepeatIcon, ShareIcon } from './icons'
import { QrCode } from './QrCode'

/**
 * The result as a boarding pass: the code on a departures-board row, the details under it,
 * and a tear-off stub with the QR code for the other device's camera.
 */
export function ShareTicket({ result, onReset }: { result: CompleteShareResponse; onReset: () => void }) {
  const { t, locale } = useI18n()
  const [copied, setCopied] = useState<'code' | 'link'>()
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
    <section className="space-y-3">
      <div className="animate-print grid overflow-hidden rounded-3xl border border-line bg-card sm:grid-cols-[minmax(0,1fr)_auto] sm:overflow-visible">
        <div className="p-5 sm:p-6">
          <p className="text-sm font-semibold text-muted ltr:font-mono ltr:text-xs ltr:uppercase ltr:tracking-[0.18em]">{t('boardingCode')}</p>
          <div className="mt-3">
            <FlapCode code={result.code} testId="share-code" />
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="flex items-center gap-1.5 text-muted">
                <ClockIcon size={14} />
                {t('expiresLabel')}
              </dt>
              <dd className="mt-0.5 font-medium">{formatExpiry(result.expiresAt, locale)}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-muted">
                <RepeatIcon size={14} />
                {t('downloadsLabel')}
              </dt>
              <dd className="mt-0.5 font-medium">
                {left === 1 ? t('downloadsLeftOne') : t('downloadsLeft').replace('{n}', new Intl.NumberFormat(locale).format(left))}
              </dd>
            </div>
          </dl>
        </div>

        {/* the stub: torn off along the dashed line (across on phones, upright beside the pass on wider screens) */}
        <div className="perforation sm:hidden" />
        <div className="flex items-center justify-center gap-4 p-5 sm:perforation-y sm:flex-col sm:px-6">
          <div className="rounded-xl bg-white p-2">
            <QrCode value={link} alt={t('qrAlt')} size={104} />
          </div>
          <p className="text-sm font-semibold text-muted ltr:font-mono ltr:text-xs ltr:uppercase ltr:tracking-[0.18em]">{t('boardingScan')}</p>
        </div>
      </div>

      <div className="flex gap-2">
        <button type="button" className={action} onClick={() => copy(result.code, 'code')}>
          {copied === 'code' ? <CheckIcon size={18} className="animate-stamp text-ok" /> : <CopyIcon size={18} />}
          {copied === 'code' ? t('copied') : t('copyCode')}
        </button>
        <button type="button" className={action} onClick={() => copy(link, 'link')}>
          {copied === 'link' ? <CheckIcon size={18} className="animate-stamp text-ok" /> : <LinkIcon size={18} />}
          {copied === 'link' ? t('copied') : t('copyLink')}
        </button>
        {canShare && (
          <button type="button" className={action} onClick={() => navigator.share({ url: link }).catch(() => undefined)}>
            <ShareIcon size={18} />
            {t('share')}
          </button>
        )}
      </div>

      <button type="button" onClick={onReset} className="h-12 w-full rounded-2xl text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
        {t('sendAnother')}
      </button>
    </section>
  )
}
