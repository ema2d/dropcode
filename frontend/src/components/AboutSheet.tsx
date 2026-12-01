import { useEffect, useRef } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { CloseIcon, ShieldIcon } from './icons'
import { StepDropArt, StepPhoneArt, StepTicketArt } from './illustrations'

/** "How it works": a bottom sheet on phones, a centred card on larger screens. */
export function AboutSheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n()
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeButton.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      previous?.focus()
    }
  }, [onClose])

  const steps = [
    { art: <StepDropArt />, text: t('aboutStep1') },
    { art: <StepTicketArt />, text: t('aboutStep2') },
    { art: <StepPhoneArt />, text: t('aboutStep3') },
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        aria-label={t('close')}
        tabIndex={-1}
        onClick={onClose}
        className="animate-fade absolute inset-0 cursor-default bg-ink/40"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        className="animate-sheet relative w-full max-w-md rounded-t-3xl border border-line bg-card px-6 pb-8 pt-5 sm:rounded-3xl sm:pb-6"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line sm:hidden" aria-hidden />
        <div className="flex items-start justify-between gap-4">
          <h2 id="about-title" className="text-lg font-bold">
            {t('aboutTitle')}
          </h2>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="-m-2 grid size-10 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink"
          >
            <CloseIcon />
          </button>
        </div>

        <ol className="mt-5 space-y-3">
          {steps.map((step, i) => (
            <li key={i} className="flex items-center gap-4 rounded-2xl bg-paper p-3" style={{ animationDelay: `${80 + i * 60}ms` }}>
              <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-card">{step.art}</span>
              <span className="flex items-baseline gap-2">
                <span className="font-mono text-sm font-semibold text-muted">{i + 1}</span>
                <span className="font-medium">{step.text}</span>
              </span>
            </li>
          ))}
        </ol>

        <div className="mt-5 flex gap-3 text-sm leading-relaxed text-muted">
          <ShieldIcon size={20} className="mt-0.5 shrink-0 text-ink" />
          <p>
            {t('aboutPrivacy')} {t('aboutNoPassword')}
          </p>
        </div>
      </section>
    </div>
  )
}
