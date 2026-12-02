import { useState } from 'react'
import type { DayStats } from './api'

/**
 * One series per chart (so no legend: the title names it), daily bars in ink.
 * Time runs left to right even in the Arabic page, like a calendar strip.
 * Hover or focus a day for its exact value; the table view lists every day.
 */
export function DailyChart({
  days,
  value,
  format,
  label,
  scaleTop,
}: {
  days: DayStats[]
  value: (d: DayStats) => number
  format: (n: number) => string
  label: string
  /** Rounds the largest value up to the axis top. */
  scaleTop: (max: number) => number
}) {
  const [active, setActive] = useState<number | null>(null)
  const [asTable, setAsTable] = useState(false)
  const top = scaleTop(Math.max(0, ...days.map(value)))
  const ticks = [top, top / 2, 0]
  const dayLabel = (iso: string) =>
    new Intl.DateTimeFormat('ar-SA', { day: 'numeric', month: 'short', calendar: 'gregory', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
  const edges = new Set([0, Math.floor((days.length - 1) / 2), days.length - 1])

  return (
    <figure className="rounded-3xl border border-line bg-card p-5">
      <figcaption className="flex items-center justify-between gap-3">
        <span className="font-bold">{label}</span>
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          className="h-9 rounded-full border border-line px-3 text-sm text-muted hover:border-ink hover:text-ink"
        >
          {asTable ? 'عرض كرسم' : 'عرض كجدول'}
        </button>
      </figcaption>

      {asTable ? (
        <div className="mt-4 max-h-80 overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-muted">
              <tr><th className="py-2 text-start font-medium">اليوم</th><th className="py-2 text-end font-medium">{label}</th></tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.date} className="border-t border-line">
                  <td className="py-2">{dayLabel(d.date)}</td>
                  <td className="py-2 text-end font-mono">{format(value(d))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div dir="ltr" className="mt-4 flex gap-3">
          {/* y axis: three recessive ticks */}
          <div className="flex h-48 flex-col justify-between text-right text-xs text-muted" aria-hidden>
            {ticks.map((t) => <span key={t} className="-my-2 leading-4">{format(t)}</span>)}
          </div>
          <div className="relative flex-1">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-48" aria-hidden>
              <div className="absolute inset-x-0 top-0 border-t border-dashed border-line" />
              <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
              <div className="absolute inset-x-0 bottom-0 border-t border-field" />
            </div>
            <div className="relative flex h-48 items-end gap-[2px]" onMouseLeave={() => setActive(null)}>
              {days.map((d, i) => {
                const v = value(d)
                const pct = top === 0 ? 0 : (v / top) * 100
                return (
                  <div
                    key={d.date}
                    tabIndex={0}
                    aria-label={`${dayLabel(d.date)}: ${format(v)}`}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className="group flex h-full flex-1 cursor-default items-end outline-none"
                  >
                    <div
                      className={`w-full rounded-t-[4px] ${active === i ? 'bg-accent' : 'bg-ink'} group-focus-visible:bg-accent`}
                      style={{ height: v === 0 ? 0 : `max(${pct}%, 2px)` }}
                    />
                  </div>
                )
              })}
            </div>
            {active !== null && (
              <div
                role="status"
                className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-xl bg-ink px-3 py-1.5 text-sm text-paper"
                style={{ left: `${((active + 0.5) / days.length) * 100}%` }}
                dir="rtl"
              >
                {dayLabel(days[active].date)} · <span className="font-mono">{format(value(days[active]))}</span>
              </div>
            )}
            <div className="mt-2 flex text-xs text-muted" aria-hidden>
              {days.map((d, i) => (
                <span key={d.date} className="flex-1 text-center">{edges.has(i) ? dayLabel(d.date) : ''}</span>
              ))}
            </div>
          </div>
        </div>
      )}
    </figure>
  )
}
