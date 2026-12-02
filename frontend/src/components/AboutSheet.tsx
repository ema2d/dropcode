import { useEffect, useRef } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { CloseIcon } from './icons'
import { WhyList } from './WhyList'

/** "Why Dropcode": what it is good for, as a bottom sheet on phones and a centred card on larger screens. */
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
        className="animate-sheet relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-line bg-card px-6 pb-8 pt-5 sm:rounded-3xl sm:pb-6"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line sm:hidden" aria-hidden />
        <div className="flex items-start justify-between gap-4">
          <h2 id="about-title" className="text-lg font-bold">
            {t('whyTitle')}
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

        <div className="mt-6">
          <WhyList />
        </div>

        <p className="mt-6 rounded-2xl bg-paper px-4 py-3 text-sm leading-relaxed text-muted">{t('whyNote')}</p>
      </section>
    </div>
  )
}
