import { useEffect, useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import {
  type BeforeInstallPromptEvent,
  type InstallMode,
  isStandalone,
  manualInstallMode,
  rememberDismissed,
  wasDismissedRecently,
} from '../lib/install'
import { CloseIcon, ShareIcon } from './icons'

/** Wait a moment before offering, so the first thing people see is the tool itself. */
const SHOW_AFTER_MS = 2500

/**
 * A slim, quiet strip above the header offering to install Dropcode as an app. Shown only where it
 * works, never once installed, and after "not now" it stays away for a month.
 */
export function InstallBanner() {
  const { t } = useI18n()
  const [mode, setMode] = useState<InstallMode>(null)
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (isStandalone() || wasDismissedRecently()) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const show = (next: InstallMode) => {
      setMode(next)
      clearTimeout(timer)
      timer = setTimeout(() => setVisible(true), SHOW_AFTER_MS)
    }
    const onPrompt = (e: Event) => {
      e.preventDefault() // we show our own, calmer offer instead of the browser's mini-bar
      setPromptEvent(e as BeforeInstallPromptEvent)
      show('prompt')
    }
    const onInstalled = () => setVisible(false)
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

  if (!visible || !mode) return null

  const close = () => {
    rememberDismissed()
    setVisible(false)
  }

  async function install() {
    if (!promptEvent) return
    await promptEvent.prompt()
    const { outcome } = await promptEvent.userChoice
    setPromptEvent(null)
    if (outcome === 'accepted') setVisible(false)
    else close()
  }

  return (
    <aside aria-label={t('installTitle')} className="animate-rise border-b border-line bg-card">
      <div className="flex w-full items-center gap-3 px-5 py-3 md:px-8 lg:px-12">
        <p className="min-w-0 flex-1 text-sm leading-snug">
          <span className="font-semibold">{t('installTitle')}</span>{' '}
          <span className="text-muted">
            {mode === 'prompt' && t('installText')}
            {mode === 'ios' && (
              <>
                {t('installIosBefore')} <ShareIcon size={15} className="inline align-[-2px]" />
                <span className="sr-only">{t('installShareIcon')}</span>{' '}
                {t('installIosAfter')}
              </>
            )}
            {mode === 'mac-safari' && t('installMac')}
          </span>
        </p>
        {mode === 'prompt' && (
          <button type="button" onClick={install} className="h-9 shrink-0 rounded-full bg-ink px-4 text-sm font-medium text-paper hover:bg-ink-soft">
            {t('installButton')}
          </button>
        )}
        <button
          type="button"
          onClick={close}
          aria-label={t('installNotNow')}
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink"
        >
          <CloseIcon size={16} />
        </button>
      </div>
    </aside>
  )
}
