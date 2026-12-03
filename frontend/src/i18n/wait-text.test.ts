import { describe, expect, it } from 'vitest'
import { waitText } from './I18nProvider'

describe('waitText', () => {
  it('says minutes for long waits instead of thousands of seconds', () => {
    expect(waitText(3394, 'en')).toBe('57 minutes')
    expect(waitText(3394, 'ar-SA')).toBe('٥٧ دقيقة')
    expect(waitText(120, 'ar-SA')).toBe('دقيقتان')
  })

  it('keeps seconds for short waits', () => {
    expect(waitText(45, 'en')).toBe('45 seconds')
    expect(waitText(1, 'en')).toBe('1 second')
  })
})
