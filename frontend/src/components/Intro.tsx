import { useI18n } from '../i18n/I18nProvider'
import { ShieldIcon } from './icons'
import { WhyList } from './WhyList'

/**
 * What Dropcode is, for screens with room to say it: headline + privacy line from tablet up,
 * and the reasons to use it from 1280px up (narrower laptops keep them in the info sheet).
 */
export function Intro() {
  const { t } = useI18n()
  return (
    <section className="hidden md:block md:text-center lg:pt-1 lg:text-start" aria-labelledby="intro-title">
      <h1 id="intro-title" className="text-balance text-3xl font-bold leading-[1.25] lg:text-[2.75rem] xl:text-5xl">
        {t('headline')}
      </h1>
      <p className="mt-4 flex items-center gap-2 text-muted md:justify-center lg:justify-start lg:text-lg">
        <ShieldIcon size={20} className="shrink-0 text-ink" />
        {t('subline')}
      </p>
      <div className="mt-12 hidden xl:block">
        <WhyList columns={2} />
      </div>
    </section>
  )
}
