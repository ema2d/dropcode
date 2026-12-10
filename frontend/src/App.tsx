import { useEffect, useState } from 'react'
import { DownloadPage } from './components/DownloadPage'
import { InfoSections } from './components/InfoSections'
import { InstallBanner } from './components/InstallBanner'
import { LegalPage } from './components/LegalPage'
import { MyFiles } from './components/MyFiles'
import { ReportPage } from './components/ReportPage'
import { SiteFooter, SiteHeader } from './components/SiteChrome'
import { UploadPage } from './components/UploadPage'
import { useI18n } from './i18n/I18nProvider'
import { legalTexts } from './legal/content'
import { api } from './lib/api'
import { countInstallOnce } from './lib/install'
import { pageFromPath, type Page } from './lib/route'
import { setPageMeta } from './lib/seo'
import { codeFromPath } from './lib/share-code'
import { takeSharedFile } from './lib/shared-file'

type Mode = 'send' | 'receive'

export function App() {
  const [page] = useState(() => pageFromPath(window.location.pathname))

  // First time this device opens Dropcode as an installed app: add one to the anonymous daily total
  useEffect(() => {
    void countInstallOnce(() => api.event('INSTALLED'))
  }, [])

  return page ? <SubPage page={page} /> : <Home />
}

/** Terms, privacy and "Report a file": same header and footer, the page in between. */
function SubPage({ page }: { page: Page }) {
  const { t, lang } = useI18n()
  const title = page === 'report' ? t('reportTitle') : legalTexts[page][lang].title

  useEffect(() => {
    setPageMeta({ title: `${title} · Dropcode` })
  }, [title])

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader home={false} />
      <main className="flex-1">
        {page === 'report' ? (
          <ReportPage initialCode={new URLSearchParams(window.location.search).get('code') ?? undefined} />
        ) : (
          <LegalPage doc={page} />
        )}
      </main>
      <SiteFooter />
    </div>
  )
}

function Home() {
  const { t } = useI18n()
  // Deep link: dropcode.app/ABC23 opens Receive with the code filled in
  const [deepLinkCode] = useState(() => codeFromPath(window.location.pathname) ?? undefined)
  const [mode, setMode] = useState<Mode>(deepLinkCode ? 'receive' : 'send')
  const [sharedFile, setSharedFile] = useState<File | null>(null)

  // Search title and text follow the language; a share link (/ABC23) is never indexed
  useEffect(() => {
    setPageMeta({ title: t('seoTitle'), description: t('seoDescription'), noindex: Boolean(deepLinkCode) })
  }, [t, deepLinkCode])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (!params.has('shared')) return
    window.history.replaceState(null, '', '/')
    takeSharedFile().then((file) => {
      if (file) {
        setMode('send')
        setSharedFile(file)
      }
    })
  }, [])

  return (
    <div className="min-h-dvh">
      <InstallBanner />
      <SiteHeader home />

      {/* The tool: centred on every screen, with room to breathe; scroll for the rest */}
      <main className="mx-auto flex min-h-[calc(100dvh-4.5rem)] w-full max-w-[32rem] flex-col items-center px-5 pb-6 pt-8 md:pt-12">
        <div role="tablist" className="grid w-full max-w-xs grid-cols-2 rounded-2xl bg-sunk p-1">
          {(['send', 'receive'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              onClick={() => setMode(id)}
              className={`h-11 rounded-xl text-[0.95rem] font-medium ${mode === id ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}
            >
              {t(id)}
            </button>
          ))}
        </div>

        <div className="flex w-full flex-1 flex-col justify-center py-10">
          {mode === 'send' ? <UploadPage sharedFile={sharedFile} /> : <DownloadPage initialCode={deepLinkCode} />}
        </div>

        <a href="#about" className="flex flex-col items-center gap-1 text-sm font-medium text-muted hover:text-ink">
          {t('learnMore')}
          <svg aria-hidden width="1.25rem" height="1.25rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="animate-bob">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </a>
      </main>

      <MyFiles />
      <InfoSections />
    </div>
  )
}
