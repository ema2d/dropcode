import { useEffect, useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import {
  type BeforeInstallPromptEvent,
  type InstallMode,
  isStandalone,
  manualInstallMode,
  rememberDismissedThisVisit,
  wasDismissedThisVisit,
} from '../lib/install'
import { CloseIcon, ShareIcon } from './icons'

/** Wait a moment before offering, so the first thing people see is the tool itself. */
const SHOW_AFTER_MS = 2500
/** Length of the open and close animation (keep in step with the classes below). */
const ANIMATION_MS = 450

/**
 * A strip above the header offering to install Dropcode as an app. It opens smoothly on every visit,
 * never when Dropcode already runs as the installed app, and closes smoothly for the rest of the visit.
 */
export function InstallBanner() {
  const { t } = useI18n()
  const [mode, setMode] = useState<InstallMode>(null)
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null)
  // mounted: in the page at all; open: expanded (its height and opacity animate between the two)
  const [mounted, setMounted] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (isStandalone() || wasDismissedThisVisit()) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const show = (next: InstallMode) => {
      setMode(next)
      clearTimeout(timer)
      timer = setTimeout(() => {
        setMounted(true)
        // next frame: start collapsed, then expand, so the opening animates
        requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)))
      }, SHOW_AFTER_MS)
    }
    const onPrompt = (e: Event) => {
      e.preventDefault() // our own calmer offer instead of the browser's mini-bar
      setPromptEvent(e as BeforeInstallPromptEvent)
      show('prompt')
    }
    // installed from the browser's own menu while the page is open
    const onInstalled = () => setOpen(false)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    const manual = manualInstallMode(navigator.userAgent, navigator.maxTouchPoints ?? 0)
    if (manual) show(manual)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  // after the closing animation, take it out of the page
  useEffect(() => {
    if (open || !mounted) return
    const timer = setTimeout(() => setMounted(false), ANIMATION_MS)
    return () => clearTimeout(timer)
  }, [open, mounted])

  if (!mounted || !mode) return null

  const close = () => {
    rememberDismissedThisVisit()
    setOpen(false)
  }

  async function install() {
    if (!promptEvent) return
    await promptEvent.prompt()
    const { outcome } = await promptEvent.userChoice
    setPromptEvent(null)
    if (outcome === 'accepted') setOpen(false)
    else close()
  }

  return (
    // grid-rows 0fr → 1fr animates the real height, so the page below slides down and back up smoothly
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-[450ms] ease-[var(--ease-out-soft)] ${
        open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
      }`}
    >
      <aside aria-label={t('installTitle')} aria-hidden={!open} className="overflow-hidden">
        <div className={`border-b border-line bg-card transition-transform duration-[450ms] ease-[var(--ease-out-soft)] ${open ? 'translate-y-0' : '-translate-y-full'}`}>
          <div className="relative flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 px-14 py-3.5 text-center md:py-4">
            <p className="text-[0.95rem] leading-snug md:text-[1.05rem]">
              <span className="font-semibold">{t('installTitle')}</span>
              <span className="block text-muted sm:inline sm:ms-2">
                {mode === 'prompt' && t('installText')}
                {mode === 'ios' && (
                  <>
                    {t('installIosBefore')} <ShareIcon size={17} className="inline align-[-3px]" />
                    <span className="sr-only">{t('installShareIcon')}</span> {t('installIosAfter')}
                  </>
                )}
                {mode === 'mac-safari' && t('installMac')}
              </span>
            </p>
            {mode === 'prompt' && (
              <button type="button" onClick={install} tabIndex={open ? 0 : -1} className="h-10 shrink-0 rounded-full bg-ink px-5 text-[0.95rem] font-medium text-paper hover:bg-ink-soft">
                {t('installButton')}
              </button>
            )}
            <button
              type="button"
              onClick={close}
              tabIndex={open ? 0 : -1}
              aria-label={t('installNotNow')}
              className="absolute end-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink md:end-6"
            >
              <CloseIcon size={18} />
            </button>
          </div>
        </div>
      </aside>
    </div>
  )
}
