import { useCallback, useState } from 'react'

export type Theme = 'light' | 'dark'
const KEY = 'dropcode.theme'
/** The visitor's own choice, if they made one; otherwise the site is light (it does not follow the device). */
export function savedTheme(storage: Storage = localStorage): Theme | null {
  const value = storage.getItem(KEY)
  return value === 'light' || value === 'dark' ? value : null
}

export function applyTheme(theme: Theme | null, root: HTMLElement = document.documentElement) {
  if (theme) root.dataset.theme = theme
  else delete root.dataset.theme
  // the browser bar colour follows too
  const effective = theme ?? 'light'
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = effective === 'dark' ? '#16130f' : '#f2ede4'
  })
}

/** Light/dark toggle: starts light, remembers the visitor's choice on this device. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => savedTheme() ?? 'light')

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
