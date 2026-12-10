// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { applyTheme, savedTheme } from './theme'

class MemoryStorage {
  private data = new Map<string, string>()
  getItem(k: string) { return this.data.get(k) ?? null }
  setItem(k: string, v: string) { this.data.set(k, v) }
}

describe('theme', () => {
  it('only trusts a saved light/dark choice', () => {
    const s = new MemoryStorage() as unknown as Storage
    expect(savedTheme(s)).toBeNull()
    s.setItem('dropcode.theme', 'dark')
    expect(savedTheme(s)).toBe('dark')
    s.setItem('dropcode.theme', 'purple')
    expect(savedTheme(s)).toBeNull()
  })

  it('marks the page and the browser bar colour', () => {
    const meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.append(meta)
    applyTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(meta.content).toBe('#16130f')
    applyTheme('light')
    expect(meta.content).toBe('#f2ede4')
    applyTheme(null)
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })
})
