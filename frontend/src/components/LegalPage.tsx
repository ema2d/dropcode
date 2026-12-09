import { useI18n } from '../i18n/I18nProvider'
import { legalTexts, type LegalDoc } from '../legal/content'
import { BackIcon } from './icons'

export function BackHome() {
  const { t } = useI18n()
  return (
    <a href="/" className="-ms-2 inline-flex h-10 items-center gap-1 rounded-full pe-3 ps-2 text-sm font-medium text-muted hover:bg-card hover:text-ink">
      <BackIcon size={18} />
      {t('backHome')}
    </a>
  )
}

/** Terms and privacy: plain reading pages, one column, comfortable line length. */
export function LegalPage({ doc }: { doc: LegalDoc }) {
  const { t, lang, locale } = useI18n()
  const text = legalTexts[doc][lang]
  const updated = new Intl.DateTimeFormat(locale, { dateStyle: 'long', calendar: 'gregory' }).format(new Date(`${text.updated}T12:00:00Z`))
  return (
    <article className="animate-rise mx-auto w-full max-w-2xl px-5 pb-20 pt-8 md:pt-12">
      <BackHome />
      <h1 className="mt-6 text-3xl font-bold md:text-4xl">{text.title}</h1>
      <p className="mt-2 text-sm text-muted">{t('lastUpdated').replace('{date}', updated)}</p>
      <p className="mt-6 text-lg leading-relaxed">{text.intro}</p>
      <div className="mt-10 space-y-8">
        {text.sections.map((section) => (
          <section key={section.title}>
            <h2 className="text-xl font-bold">{section.title}</h2>
            <div className="mt-3 space-y-2 leading-relaxed text-muted">
              {section.body.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </article>
  )
}
