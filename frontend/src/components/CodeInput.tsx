import { useEffect, useId, useRef, useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { CODE_LENGTH, cleanCodeInput, isValidCode } from '../lib/share-code'

interface Props {
  initialCode?: string
  disabled?: boolean
  /** Changes every time a code is rejected: the field shakes once. */
  errorKey?: number
  onComplete: (code: string) => void
}

/**
 * One plain field for the code. It cleans what you type or paste (spaces, dashes, lowercase,
 * letters that never appear in codes) and opens the file by itself once 5 valid characters are in.
 */
export function CodeInput({ initialCode = '', disabled, errorKey = 0, onComplete }: Props) {
  const { t } = useI18n()
  const id = useId()
  const [value, setValue] = useState(() => cleanCodeInput(initialCode).slice(0, CODE_LENGTH))
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!initialCode) input.current?.focus()
  }, [initialCode])

  function change(raw: string) {
    const next = cleanCodeInput(raw).slice(0, CODE_LENGTH)
    setValue(next)
    if (isValidCode(next)) onComplete(next)
  }

  return (
    <form
      key={errorKey}
      onSubmit={(e) => {
        e.preventDefault()
        if (isValidCode(value)) onComplete(value)
      }}
      className={`flex w-full gap-2 ${errorKey ? 'animate-shake' : ''}`}
    >
      <label htmlFor={id} className="sr-only">
        {t('codeLabel')}
      </label>
      <input
        ref={input}
        id={id}
        value={value}
        disabled={disabled}
        dir="ltr"
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder={t('codePlaceholder')}
        onChange={(e) => change(e.target.value)}
        className="h-16 min-w-0 flex-1 rounded-2xl border border-field bg-card px-5 text-center font-mono text-[1.75rem] font-semibold uppercase tracking-[0.3em] text-ink outline-none placeholder:tracking-[0.3em] placeholder:text-muted/50 focus:border-ink focus:ring-2 focus:ring-ink/15 disabled:animate-pulse-soft"
      />
      <button
        type="submit"
        disabled={disabled || !isValidCode(value)}
        className="h-16 shrink-0 rounded-2xl bg-ink px-6 font-medium text-paper hover:bg-ink-soft disabled:bg-sunk disabled:text-muted"
      >
        {t('openFile')}
      </button>
    </form>
  )
}
