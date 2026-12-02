import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { CODE_LENGTH, cleanCodeInput } from '../lib/share-code'

interface Props {
  initialCode?: string
  disabled?: boolean
  /** Changes every time a code is rejected: the boxes shake once. */
  errorKey?: number
  onComplete: (code: string) => void
}

/** Five boxes; typing moves to the next box, Backspace goes back, pasting fills all. */
export function CodeInput({ initialCode = '', disabled, errorKey = 0, onComplete }: Props) {
  const { t } = useI18n()
  const [chars, setChars] = useState<string[]>(() => toChars(initialCode))
  const inputs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    if (!initialCode) inputs.current[0]?.focus()
  }, [initialCode])

  const update = (next: string[], focusIndex: number) => {
    setChars(next)
    inputs.current[Math.min(focusIndex, CODE_LENGTH - 1)]?.focus()
    const code = next.join('')
    if (code.length === CODE_LENGTH) onComplete(code)
  }

  const handleChange = (index: number, value: string) => {
    const cleaned = cleanCodeInput(value)
    if (!cleaned) return
    if (cleaned.length > 1) {
      // Autofill or fast typing: spread the characters from this box onwards
      const next = [...chars]
      ;[...cleaned].slice(0, CODE_LENGTH - index).forEach((c, i) => (next[index + i] = c))
      update(next, index + cleaned.length)
      return
    }
    const next = [...chars]
    next[index] = cleaned
    update(next, index + 1)
  }

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Backspace') return
    e.preventDefault()
    const next = [...chars]
    if (next[index]) {
      next[index] = ''
      setChars(next)
    } else if (index > 0) {
      next[index - 1] = ''
      setChars(next)
      inputs.current[index - 1]?.focus()
    }
  }

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const pasted = cleanCodeInput(e.clipboardData.getData('text')).slice(0, CODE_LENGTH)
    if (pasted) update(toChars(pasted), pasted.length)
  }

  return (
    // Codes are Latin: keep left-to-right even in the Arabic layout
    <div key={errorKey} dir="ltr" className={`flex w-full justify-start gap-2 sm:gap-3 ${errorKey ? 'animate-shake' : ''}`}>
      {chars.map((char, i) => (
        // Each box is a split-flap tile: the hairline across the middle is the split between the flaps
        <span key={i} className="relative aspect-[4/5] w-full min-w-0 max-w-[5.5rem] flex-1">
        <input
          ref={(el) => {
            inputs.current[i] = el
          }}
          value={char}
          disabled={disabled}
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={CODE_LENGTH}
          aria-label={`${t('codeDigit')} ${i + 1}`}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className={`absolute inset-0 size-full rounded-lg border text-center font-mono text-[clamp(1.8rem,8vw,2.8rem)] font-semibold uppercase text-ink caret-accent outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/20 focus-visible:outline-none disabled:animate-pulse-soft ${
            char ? 'animate-flap border-ink/50 bg-sunk' : 'border-field bg-card'
          }`}
        />
        <span aria-hidden className="pointer-events-none absolute inset-x-1 top-1/2 h-px bg-black/40" />
        </span>
      ))}
    </div>
  )
}

function toChars(code: string): string[] {
  const cleaned = cleanCodeInput(code).slice(0, CODE_LENGTH)
  return Array.from({ length: CODE_LENGTH }, (_, i) => cleaned[i] ?? '')
}
