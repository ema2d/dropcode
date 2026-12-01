import { useEffect, useState } from 'react'
import { AboutSheet } from './components/AboutSheet'
import { DownloadPage } from './components/DownloadPage'
import { InfoIcon } from './components/icons'
import { Logo } from './components/Logo'
import { UploadPage } from './components/UploadPage'
import { useI18n } from './i18n/I18nProvider'
import { codeFromPath } from './lib/share-code'
import { takeSharedFile } from './lib/shared-file'

type Mode = 'send' | 'receive'

export function App() {
  const { t, toggleLang } = useI18n()
  // Deep link: dropcode.app/ABC23 opens Receive with the code filled in
  const [deepLinkCode] = useState(() => codeFromPath(window.location.pathname) ?? undefined)
  const [mode, setMode] = useState<Mode>(deepLinkCode ? 'receive' : 'send')
  const [sharedFile, setSharedFile] = useState<File | null>(null)
  const [aboutOpen, setAboutOpen] = useState(false)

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
    <div className="mx-auto flex min-h-dvh w-full max-w-[28rem] flex-col px-5 pb-10 pt-5 sm:justify-center sm:pb-24 sm:pt-16">
      <header className="flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t('switchLanguageLabel')}
            className="h-10 rounded-full px-3 text-sm font-medium text-muted hover:bg-card hover:text-ink"
          >
            {t('switchLanguage')}
          </button>
          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            aria-label={t('howItWorks')}
            aria-haspopup="dialog"
            className="grid size-10 place-items-center rounded-full text-muted hover:bg-card hover:text-ink"
          >
            <InfoIcon size={22} />
          </button>
        </div>
      </header>

      <nav role="tablist" className="mt-8 grid grid-cols-2 rounded-2xl bg-sunk p-1">
        {(['send', 'receive'] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            onClick={() => setMode(id)}
            className={`h-11 rounded-xl text-[0.95rem] font-medium ${
              mode === id ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
            }`}
          >
            {t(id)}
          </button>
        ))}
      </nav>

      <main className="mt-6 flex-1 sm:min-h-[26rem] sm:flex-none">
        {mode === 'send' ? <UploadPage sharedFile={sharedFile} /> : <DownloadPage initialCode={deepLinkCode} />}
      </main>

      {aboutOpen && <AboutSheet onClose={() => setAboutOpen(false)} />}
    </div>
  )
}
