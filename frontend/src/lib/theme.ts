import { useCallback, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'
const KEY = 'dropcode.theme'
const darkQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)')

/** The visitor's own choice, if they made one; otherwise the page follows the device (CSS media query). */
export function savedTheme(storage: Storage = localStorage): Theme | null {
  const value = storage.getItem(KEY)
  return value === 'light' || value === 'dark' ? value : null
}

export function applyTheme(theme: Theme | null, root: HTMLElement = document.documentElement) {
  if (theme) root.dataset.theme = theme
  else delete root.dataset.theme
  // the browser bar colour follows too
  const effective = theme ?? (darkQuery()?.matches ? 'dark' : 'light')
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = effective === 'dark' ? '#16130f' : '#f2ede4'
  })
}

/** Light/dark toggle: starts from the device setting, remembers the visitor's choice on this device. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => savedTheme() ?? (darkQuery()?.matches ? 'dark' : 'light'))

  useEffect(() => {
    // follow the device while the visitor has not chosen
    const q = darkQuery()
    if (!q) return
    const onChange = () => {
      if (!savedTheme()) setTheme(q.matches ? 'dark' : 'light')
    }
    q.addEventListener?.('change', onChange)
    return () => q.removeEventListener?.('change', onChange)
  }, [])

  const toggle = useCallback(() => {
    setTheme((current) => {
      const next: Theme = current === 'dark' ? 'light' : 'dark'
      localStorage.setItem(KEY, next)
      applyTheme(next)
      return next
    })
  }, [])

  return { theme, toggle }
}
