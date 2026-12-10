import { describe, expect, it } from 'vitest'
import { splitFileName, toWesternDigits } from './text'

describe('splitFileName', () => {
  it('keeps the extension apart so it stays visible when the name is cut', () => {
    expect(splitFileName('a very long holiday name.jpeg')).toEqual({ base: 'a very long holiday name', ext: '.jpeg' })
    expect(splitFileName('تقرير الربع الأول.pdf')).toEqual({ base: 'تقرير الربع الأول', ext: '.pdf' })
    expect(splitFileName('archive.tar.gz')).toEqual({ base: 'archive.tar', ext: '.gz' })
  })

  it('leaves names without a real extension whole', () => {
    expect(splitFileName('README')).toEqual({ base: 'README', ext: '' })
    expect(splitFileName('.env')).toEqual({ base: '.env', ext: '' })
    expect(splitFileName('notes.')).toEqual({ base: 'notes.', ext: '' })
    expect(splitFileName('v1. final draft')).toEqual({ base: 'v1. final draft', ext: '' })
  })
})

describe('toWesternDigits', () => {
  it('turns Arabic and Persian digits into 0-9 and drops everything else', () => {
    expect(toWesternDigits('١٢')).toBe('12')
    expect(toWesternDigits('۳۰')).toBe('30')
    expect(toWesternDigits('2٥')).toBe('25')
    expect(toWesternDigits('a-3 ')).toBe('3')
    expect(toWesternDigits('')).toBe('')
  })
})
