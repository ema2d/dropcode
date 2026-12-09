/** The few pages besides the home page. Paths are longer than a share code, so /ABC23 deep links never collide. */
export type Page = 'terms' | 'privacy' | 'security' | 'report'

const PAGES: Readonly<Record<string, Page>> = {
  '/legal/terms': 'terms',
  '/legal/privacy': 'privacy',
  '/legal/security': 'security',
  '/report': 'report',
}

export function pageFromPath(pathname: string): Page | null {
  return PAGES[pathname.replace(/\/+$/, '').toLowerCase()] ?? null
}

export const PAGE_PATHS: Readonly<Record<Page, string>> = {
  terms: '/legal/terms',
  privacy: '/legal/privacy',
  security: '/legal/security',
  report: '/report',
}
