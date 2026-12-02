import { useEffect, useRef, useState } from 'react'
import { AboutSheet } from './components/AboutSheet'
import { DownloadPage } from './components/DownloadPage'
import { InfoIcon } from './components/icons'
import { Logo } from './components/Logo'
import { UploadPage } from './components/UploadPage'
import { useI18n } from './i18n/I18nProvider'
import { codeFromPath } from './lib/share-code'
import { takeSharedFile } from './lib/shared-file'

/**
 * Departures and arrivals: sending lives on paper, receiving on ink.
 * Wide screens show both halves side by side; phones stack them, send first.
 */
export function App() {
  const { t } = useI18n()
  // Deep link: dropcode.app/ABC23 fills in the receive half (and scrolls to it on phones)
  const [deepLinkCode] = useState(() => codeFromPath(window.location.pathname) ?? undefined)
  const [sharedFile, setSharedFile] = useState<File | null>(null)
  const [aboutOpen, setAboutOpen] = useState(false)
  const receiveRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (deepLinkCode) receiveRef.current?.scrollIntoView({ block: 'start' })
  }, [deepLinkCode])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (!params.has('shared')) return
    window.history.replaceState(null, '', '/')
    takeSharedFile().then((file) => file && setSharedFile(file))
  }, [])

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-2">
      <section aria-labelledby="send-title" className="flex flex-col px-5 pb-14 pt-5 md:px-10 lg:min-h-dvh lg:px-14 lg:pt-8 xl:px-20">
        <header className="flex items-center justify-between">
          <Logo />
          <div className="lg:hidden">
            <Controls onAbout={() => setAboutOpen(true)} />
          </div>
        </header>
        <div className="mx-auto flex w-full max-w-[30rem] flex-1 flex-col justify-center pt-10 lg:pt-0">
          <Heading id="send-title" eyebrow={t('sendEyebrow')} title={t('sendTitle')} sub={t('sendSub')} />
          <div className="mt-8">
            <UploadPage sharedFile={sharedFile} />
          </div>
        </div>
      </section>

      <section
        ref={receiveRef}
        aria-labelledby="receive-title"
        className="theme-ink flex flex-col px-5 pb-14 pt-12 md:px-10 lg:min-h-dvh lg:px-14 lg:pt-8 xl:px-20"
      >
        <div className="hidden justify-end lg:flex">
          <Controls onAbout={() => setAboutOpen(true)} />
        </div>
        <div className="mx-auto flex w-full max-w-[30rem] flex-1 flex-col justify-center">
          <Heading id="receive-title" eyebrow={t('receiveEyebrow')} title={t('receiveTitle')} sub={t('receiveSub')} />
          <div className="mt-8">
            <DownloadPage initialCode={deepLinkCode} />
          </div>
        </div>
      </section>

      {aboutOpen && <AboutSheet onClose={() => setAboutOpen(false)} />}
    </div>
  )
}

function Heading({ id, eyebrow, title, sub }: { id: string; eyebrow: string; title: string; sub: string }) {
  return (
    <div>
      <p className="text-sm font-semibold text-muted ltr:font-mono ltr:text-xs ltr:uppercase ltr:tracking-[0.2em]">{eyebrow}</p>
      <h2 id={id} className="mt-3 text-[2.6rem] font-bold leading-[1.15] ltr:tracking-tight lg:text-[3.4rem]">
        {title}
      </h2>
      <p className="mt-3 text-muted">{sub}</p>
    </div>
  )
}

function Controls({ onAbout }: { onAbout: () => void }) {
  const { t, toggleLang } = useI18n()
  return (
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
        onClick={onAbout}
        aria-label={t('howItWorks')}
        aria-haspopup="dialog"
        className="grid size-10 place-items-center rounded-full text-muted hover:bg-card hover:text-ink"
      >
        <InfoIcon size={22} />
      </button>
    </div>
  )
}
