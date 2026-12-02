// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider'
import { CodeInput } from './CodeInput'

function setup(initialCode?: string) {
  const onComplete = vi.fn()
  render(
    <I18nProvider lang="en">
      <CodeInput initialCode={initialCode} onComplete={onComplete} />
    </I18nProvider>,
  )
  return { onComplete, field: screen.getByLabelText('Code') as HTMLInputElement, user: userEvent.setup() }
}

describe('CodeInput', () => {
  it('opens the file by itself once 5 valid characters are typed', async () => {
    const { onComplete, field, user } = setup()
    await user.type(field, 'abc2')
    expect(onComplete).not.toHaveBeenCalled()
    await user.type(field, '3')
    expect(field.value).toBe('ABC23')
    expect(onComplete).toHaveBeenCalledWith('ABC23')
  })

  it('drops characters that are never in a code', async () => {
    const { field, user } = setup()
    await user.type(field, 'O0-I1 L')
    expect(field.value).toBe('')
  })

  it('cleans a pasted code', async () => {
    const { onComplete, field, user } = setup()
    await user.click(field)
    await user.paste(' abc-23 ')
    expect(onComplete).toHaveBeenCalledWith('ABC23')
  })

  it('the Open button works too, and only for a full code', async () => {
    const { onComplete, field, user } = setup()
    const open = screen.getByRole('button', { name: 'Open' })
    await user.type(field, 'AB')
    expect(open).toBeDisabled()
    await user.type(field, 'C23')
    onComplete.mockClear()
    await user.click(open)
    expect(onComplete).toHaveBeenCalledWith('ABC23')
  })

  it('prefills from a deep link', () => {
    const { field } = setup('XYZ23')
    expect(field.value).toBe('XYZ23')
  })
})
