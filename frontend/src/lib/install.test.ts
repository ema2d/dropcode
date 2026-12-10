import { describe, expect, it, vi } from 'vitest'
import { countInstallOnce, isIosDevice, manualInstallMode, rememberDismissedThisVisit, wasDismissedThisVisit } from './install'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const MAC_FIREFOX = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:133.0) Gecko/20100101 Firefox/133.0'

class MemoryStorage {
  private data = new Map<string, string>()
  getItem(k: string) { return this.data.get(k) ?? null }
  setItem(k: string, v: string) { this.data.set(k, v) }
}

const win = (standalone: boolean) => ({ matchMedia: () => ({ matches: standalone }), navigator: {} }) as unknown as Window

describe('manualInstallMode', () => {
  it('tells iPhone/iPad (Share → Add to Home Screen) and Mac Safari (File → Add to Dock) apart', () => {
    expect(manualInstallMode(IPHONE, 5)).toBe('ios')
    expect(manualInstallMode(MAC_SAFARI, 5)).toBe('ios') // iPadOS reports itself as a Mac with touch
    expect(manualInstallMode(MAC_SAFARI, 0)).toBe('mac-safari')
  })

  it('knows an iPhone or iPad (for the large-download warning)', () => {
    expect(isIosDevice(IPHONE, 5)).toBe(true)
    expect(isIosDevice(MAC_SAFARI, 5)).toBe(true)
    expect(isIosDevice(MAC_SAFARI, 0)).toBe(false)
    expect(isIosDevice(MAC_CHROME, 0)).toBe(false)
  })

  it('leaves browsers that fire their own install event (or cannot install) alone', () => {
    expect(manualInstallMode(MAC_CHROME, 0)).toBeNull()
    expect(manualInstallMode(MAC_FIREFOX, 0)).toBeNull()
  })
})

describe('"not now"', () => {
  it('lasts for this visit only (each tab keeps its own session storage)', () => {
    const visit = new MemoryStorage() as unknown as Storage
    expect(wasDismissedThisVisit(visit)).toBe(false)
    rememberDismissedThisVisit(visit)
    expect(wasDismissedThisVisit(visit)).toBe(true)
    // a new visit starts with a fresh session storage, so the offer comes back
    expect(wasDismissedThisVisit(new MemoryStorage() as unknown as Storage)).toBe(false)
  })
})

describe('countInstallOnce', () => {
  it('counts a device once, the first time it opens as an installed app', async () => {
    const storage = new MemoryStorage() as unknown as Storage
    const send = vi.fn(async () => {})
    await countInstallOnce(send, win(false), storage)
    expect(send).not.toHaveBeenCalled() // a normal browser tab is not an install

    await countInstallOnce(send, win(true), storage)
    await countInstallOnce(send, win(true), storage)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('tries again next time when sending failed (offline)', async () => {
    const storage = new MemoryStorage() as unknown as Storage
    const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
    await countInstallOnce(send, win(true), storage)
    await countInstallOnce(send, win(true), storage)
    await countInstallOnce(send, win(true), storage)
    expect(send).toHaveBeenCalledTimes(2)
  })
})
