/**
 * "Install Dropcode" (PWA): which way this browser can install it, whether it already runs installed,
 * and counting each installed device once.
 */

/** How this browser installs a web app; null when it cannot (e.g. Firefox on a computer) or already has. */
export type InstallMode = 'prompt' | 'ios' | 'mac-safari' | null

/** The event Chrome, Edge, Samsung Internet and Android browsers fire when the app can be installed. */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function isStandalone(win: Window = window): boolean {
  return win.matchMedia?.('(display-mode: standalone)').matches || (win.navigator as { standalone?: boolean }).standalone === true
}

/**
 * Browsers with an install button of their own tell us through `beforeinstallprompt`. Safari never
 * does: on iPhone/iPad it is "Share → Add to Home Screen", on a Mac "File → Add to Dock".
 */
export function manualInstallMode(ua: string, maxTouchPoints: number): InstallMode {
  const iPadOs = /Macintosh/.test(ua) && maxTouchPoints > 1
  if (/iPhone|iPad|iPod/.test(ua) || iPadOs) return 'ios'
  const macSafari = /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/.test(ua)
  return macSafari ? 'mac-safari' : null
}

/** iPhone or iPad (iPadOS reports itself as a Mac with touch). */
export function isIosDevice(ua: string = navigator.userAgent, maxTouchPoints: number = navigator.maxTouchPoints ?? 0): boolean {
  return manualInstallMode(ua, maxTouchPoints) === 'ios'
}

const DISMISSED_KEY = 'dropcode.install.dismissed'
const COUNTED_KEY = 'dropcode.install.counted'

/**
 * "Not now" lasts for this visit only (sessionStorage: this tab, until it is closed), so the offer
 * comes back the next time someone opens Dropcode, but never nags again within the same visit.
 */
export function wasDismissedThisVisit(storage: Storage = sessionStorage): boolean {
  return storage.getItem(DISMISSED_KEY) === '1'
}

export function rememberDismissedThisVisit(storage: Storage = sessionStorage) {
  storage.setItem(DISMISSED_KEY, '1')
}

/**
 * Counts this device once, the first time Dropcode opens as an installed app. That works the same on
 * every platform (iPhone included, where there is no install event), and never counts a reinstall twice.
 */
export async function countInstallOnce(send: () => Promise<void>, win: Window = window, storage: Storage = localStorage) {
  if (!isStandalone(win) || storage.getItem(COUNTED_KEY)) return
  try {
    await send()
    storage.setItem(COUNTED_KEY, '1')
  } catch {
    // offline or limited: try again next time the app opens
  }
}
