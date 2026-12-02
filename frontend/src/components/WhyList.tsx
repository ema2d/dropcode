import type { ReactNode } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import type { Key } from '../i18n/strings'
import { DevicesIcon, HourglassIcon, ShieldIcon, TicketIcon } from './icons'

const REASONS: ReadonlyArray<{ icon: ReactNode; title: Key; text: Key }> = [
  { icon: <DevicesIcon size={22} />, title: 'why1Title', text: 'why1Text' },
  { icon: <TicketIcon size={22} />, title: 'why2Title', text: 'why2Text' },
  { icon: <ShieldIcon size={22} />, title: 'why3Title', text: 'why3Text' },
  { icon: <HourglassIcon size={22} />, title: 'why4Title', text: 'why4Text' },
]

/** What makes Dropcode worth using, compared with chat apps, email, AirDrop and cloud drives. */
export function WhyList({ columns = 1 }: { columns?: 1 | 2 }) {
  const { t } = useI18n()
  return (
    <ul className={`grid gap-x-8 gap-y-5 ${columns === 2 ? 'sm:grid-cols-2' : ''}`}>
      {REASONS.map((r) => (
        <li key={r.title} className="flex gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-soft text-ink">{r.icon}</span>
          <span>
            <span className="block font-bold leading-snug">{t(r.title)}</span>
            <span className="mt-1 block text-sm leading-relaxed text-muted">{t(r.text)}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
