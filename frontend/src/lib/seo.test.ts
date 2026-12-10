// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { setPageMeta } from './seo'

describe('setPageMeta', () => {
  it('sets title and description, and marks share links noindex', () => {
    setPageMeta({ title: 'A', description: 'desc', noindex: true })
    expect(document.title).toBe('A')
    expect(document.head.querySelector<HTMLMetaElement>('meta[name="description"]')?.content).toBe('desc')
    expect(document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content).toBe('noindex, nofollow')

    setPageMeta({ title: 'B' })
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull()
  })
})
