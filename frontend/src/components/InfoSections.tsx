import type { ReactNode } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import type { Key } from '../i18n/strings'
import { X_HANDLE, X_URL } from '../lib/contact'
import { DevicesIcon, FileIcon, TicketIcon, XLogoIcon } from './icons'
import { SiteFooter } from './SiteChrome'
import { WhyList } from './WhyList'


const STEPS: ReadonlyArray<{ icon: ReactNode; title: Key; text: Key }> = [
  { icon: <FileIcon size={24} />, title: 'how1Title', text: 'how1Text' },
  { icon: <TicketIcon size={24} />, title: 'how2Title', text: 'how2Text' },
  { icon: <DevicesIcon size={24} />, title: 'how3Title', text: 'how3Text' },
]

/** Below the fold: what Dropcode is good for, then how to use it, then a short footer. */
/** Plain questions people search for ("how do I send a file from my phone to my computer"), answered on the page. */
const FAQ = [
  ['faq1Q', 'faq1A'],
  ['faq2Q', 'faq2A'],
  ['faq3Q', 'faq3A'],
  ['faq4Q', 'faq4A'],
  ['faq5Q', 'faq5A'],
] as const

export function InfoSections() {
  const { t, locale } = useI18n()
  return (
    <div id="about" className="scroll-mt-4 border-t border-line bg-card">
      <section aria-labelledby="features-title" className="mx-auto max-w-6xl px-5 py-20 md:px-10 md:py-24">
        <div className="max-w-2xl">
          <h2 id="features-title" className="text-3xl font-bold md:text-4xl">{t('featuresTitle')}</h2>
          <p className="mt-3 text-lg text-muted">{t('featuresSub')}</p>
        </div>
        <div className="mt-12">
          <WhyList columns={2} />
        </div>
      </section>

      <section aria-labelledby="how-title" className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 py-20 md:px-10 md:py-24">
          <h2 id="how-title" className="text-3xl font-bold md:text-4xl">{t('howTitle')}</h2>
          <ol className="mt-12 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="rounded-3xl border border-line bg-paper p-6">
                <div className="flex items-center justify-between">
                  <span className="grid size-12 place-items-center rounded-2xl bg-ink text-paper">{step.icon}</span>
                  <span className="font-mono text-3xl font-semibold text-muted">{new Intl.NumberFormat(locale).format(i + 1)}</span>
                </div>
                <h3 className="mt-6 text-lg font-bold">{t(step.title)}</h3>
                <p className="mt-2 leading-relaxed text-muted">{t(step.text)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="faq-title" className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 py-20 md:px-10 md:py-24">
          <h2 id="faq-title" className="text-3xl font-bold md:text-4xl">{t('faqTitle')}</h2>
          <div className="mt-10 grid gap-3 md:grid-cols-2">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group rounded-3xl border border-line bg-paper p-5 open:pb-6">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold">
                  {t(q)}
                  <span aria-hidden className="text-xl text-muted transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 leading-relaxed text-muted">{t(a)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section id="contact" aria-labelledby="contact-title" className="scroll-mt-4 border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-5 py-16 md:flex-row md:items-center md:justify-between md:px-10 md:py-20">
          <div>
            <h2 id="contact-title" className="text-3xl font-bold md:text-4xl">{t('contactTitle')}</h2>
            <p className="mt-3 text-lg text-muted">{t('contactText')}</p>
          </div>
          <a
            href={X_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('contactX')}
            className="flex h-14 items-center gap-3 rounded-2xl bg-ink px-6 text-lg font-medium text-paper hover:bg-ink-soft"
          >
            <XLogoIcon size={20} />
            <span dir="ltr">@{X_HANDLE}</span>
          </a>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
