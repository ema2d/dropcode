import { useI18n } from '../i18n/I18nProvider'
import { X_HANDLE, X_URL } from '../lib/contact'
import { useMyFiles } from '../lib/my-files'
import { PAGE_PATHS } from '../lib/route'
import { useTheme } from '../lib/theme'
import { MoonIcon, ShieldIcon, SunIcon, XLogoIcon } from './icons'
import { Logo } from './Logo'

const navLink = 'h-10 items-center rounded-full px-3 text-sm font-medium text-muted hover:bg-card hover:text-ink md:text-base'

/** The same header on every page. Away from home, the section links point back to the home page. */
export function SiteHeader({ home }: { home: boolean }) {
  const { t, locale, toggleLang } = useI18n()
  const myFiles = useMyFiles()
  const { theme, toggle: toggleTheme } = useTheme()
  const base = home ? '' : '/'
  return (
    // Full width: the logo sits in one corner of the screen and the links in the other
    <header className="flex w-full items-center justify-between px-5 pt-5 md:px-8 md:pt-6 lg:px-12">
      <Logo />
      <nav className="flex items-center gap-1">
        {myFiles.length > 0 && (
          <a href={`${base}#my-files`} className={`flex gap-1.5 ${navLink}`}>
            {t('myFilesLink')}
            <span className="grid min-w-5 place-items-center rounded-full bg-ink px-1.5 text-xs font-semibold text-paper">
              {new Intl.NumberFormat(locale).format(myFiles.length)}
            </span>
          </a>
        )}
        <a href={`${base}#about`} className={`hidden sm:flex ${navLink}`}>
          {t('aboutLink')}
        </a>
        <a href={`${base}#contact`} className={`hidden sm:flex ${navLink}`}>
          {t('contactLink')}
        </a>
        <button type="button" onClick={toggleLang} aria-label={t('switchLanguageLabel')} className={`flex ${navLink}`}>
          {t('switchLanguage')}
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? t('lightMode') : t('darkMode')}
          className="grid size-10 place-items-center rounded-full text-muted hover:bg-card hover:text-ink"
        >
          {theme === 'dark' ? <SunIcon size={19} /> : <MoonIcon size={18} />}
        </button>
      </nav>
    </header>
  )
}

export function SiteFooter() {
  const { t } = useI18n()
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-5 py-8 text-sm text-muted md:flex-row md:items-center md:justify-between md:px-10">
        <span className="flex items-center gap-2">
          <ShieldIcon size={18} className="text-ink" />
          {t('footer')}
        </span>
        <nav aria-label={t('footerNav')} className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <a href={PAGE_PATHS.terms} className="hover:text-ink">{t('termsLink')}</a>
          <a href={PAGE_PATHS.privacy} className="hover:text-ink">{t('privacyLink')}</a>
          <a href={PAGE_PATHS.security} className="hover:text-ink">{t('securityLink')}</a>
          <a href={PAGE_PATHS.report} className="hover:text-ink">{t('reportLink')}</a>
          <a href={X_URL} target="_blank" rel="noopener noreferrer" aria-label={t('contactX')} className="flex items-center gap-2 hover:text-ink">
            <XLogoIcon size={16} />
            <span dir="ltr">@{X_HANDLE}</span>
          </a>
        </nav>
      </div>
    </footer>
  )
}
