import { useEffect, useState } from 'react'
import { DownloadPage } from './components/DownloadPage'
import { InfoSections } from './components/InfoSections'
import { Logo } from './components/Logo'
import { MyFiles } from './components/MyFiles'
import { UploadPage } from './components/UploadPage'
import { useI18n } from './i18n/I18nProvider'
import { useMyFiles } from './lib/my-files'
import { codeFromPath } from './lib/share-code'
import { takeSharedFile } from './lib/shared-file'

type Mode = 'send' | 'receive'

export function App() {
  const { t, locale, toggleLang } = useI18n()
  // Deep link: dropcode.app/ABC23 opens Receive with the code filled in
  const [deepLinkCode] = useState(() => codeFromPath(window.location.pathname) ?? undefined)
  const [mode, setMode] = useState<Mode>(deepLinkCode ? 'receive' : 'send')
  const [sharedFile, setSharedFile] = useState<File | null>(null)
  const myFiles = useMyFiles()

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
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 pt-5 md:px-10 md:pt-7">
        <Logo />
        <nav className="flex items-center gap-1">
          {myFiles.length > 0 && (
            <a href="#my-files" className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted hover:bg-card hover:text-ink">
              {t('myFilesLink')}
              <span className="grid min-w-5 place-items-center rounded-full bg-ink px-1.5 text-xs font-semibold text-paper">
                {new Intl.NumberFormat(locale).format(myFiles.length)}
              </span>
            </a>
          )}
          <a href="#about" className="hidden h-10 items-center rounded-full px-3 text-sm font-medium text-muted hover:bg-card hover:text-ink sm:flex">
            {t('aboutLink')}
          </a>
          <a href="#contact" className="hidden h-10 items-center rounded-full px-3 text-sm font-medium text-muted hover:bg-card hover:text-ink sm:flex">
            {t('contactLink')}
          </a>
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t('switchLanguageLabel')}
            className="h-10 rounded-full px-3 text-sm font-medium text-muted hover:bg-card hover:text-ink"
          >
            {t('switchLanguage')}
          </button>
        </nav>
      </header>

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
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="animate-bob">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </a>
      </main>

      <MyFiles />
      <InfoSections />
    </div>
  )
}
