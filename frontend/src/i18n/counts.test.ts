import { describe, expect, it } from 'vitest'
import { downloadsText } from './counts'
import { dictionaries, type Key } from './strings'

const ar = (key: Key) => dictionaries.ar[key]
const en = (key: Key) => dictionaries.en[key]

describe('downloadsText', () => {
  it('uses the right Arabic form for 1, 2, 3–10 and 11+', () => {
    expect(downloadsText(ar, 'ar-SA', 1, 'option')).toBe('تحميل واحد')
    expect(downloadsText(ar, 'ar-SA', 2, 'left')).toBe('باقي تحميلين')
    expect(downloadsText(ar, 'ar-SA', 10, 'option')).toBe('١٠ تحميلات')
    expect(downloadsText(ar, 'ar-SA', 30, 'option')).toBe('٣٠ تحميل')
    expect(downloadsText(ar, 'ar-SA', 0, 'left')).toBe('باقي ٠ تحميل')
  })

  it('uses singular and plural in English', () => {
    expect(downloadsText(en, 'en', 1, 'left')).toBe('1 download left')
    expect(downloadsText(en, 'en', 20, 'option')).toBe('20 downloads')
  })
})
