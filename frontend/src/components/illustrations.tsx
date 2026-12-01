/**
 * Dropcode's own small drawings: paper, ink and the terracotta accent.
 * They explain what happens (a file goes into a ticket, a code comes out); nothing is decoration only.
 */
const INK = 'var(--color-ink)'
const PAPER = 'var(--color-card)'
const ACCENT = 'var(--color-accent)'
const LINE = 'var(--color-line)'

/** A file hovering over a ticket slot. `active` drops it in (drag over / file chosen). */
export function DropArt({ active = false }: { active?: boolean }) {
  return (
    <svg width="96" height="78" viewBox="0 0 96 78" aria-hidden>
      {/* the slot */}
      <rect x="14" y="58" width="68" height="12" rx="6" fill="var(--color-sunk)" />
      <rect x="22" y="62" width="52" height="4" rx="2" fill={INK} opacity="0.85" />
      {/* the file */}
      <g
        style={{
          transform: active ? 'translateY(14px)' : undefined,
          transition: 'transform 260ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        }}
      >
        <path d="M33 6h21l11 11v34a3 3 0 0 1-3 3H33a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill={PAPER} stroke={INK} strokeWidth="2" />
        <path d="M54 6v11h11" fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <path d="M48 25v15M42.5 34.5L48 40l5.5-5.5" fill="none" stroke={ACCENT} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

/** Three tiny pictures for the How it works sheet. */
export function StepDropArt() {
  return (
    <svg width="56" height="48" viewBox="0 0 56 48" aria-hidden>
      <rect x="8" y="36" width="40" height="8" rx="4" fill="var(--color-sunk)" />
      <path d="M20 4h12l7 7v19a2 2 0 0 1-2 2H20a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill={PAPER} stroke={INK} strokeWidth="1.6" />
      <path d="M28 13v10M24.5 19.5L28 23l3.5-3.5" fill="none" stroke={ACCENT} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function StepTicketArt() {
  return (
    <svg width="56" height="48" viewBox="0 0 56 48" aria-hidden>
      <path d="M6 12a3 3 0 0 1 3-3h38a3 3 0 0 1 3 3v6a4 4 0 0 0 0 8v6a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-6a4 4 0 0 0 0-8z" fill={PAPER} stroke={INK} strokeWidth="1.6" />
      {[13, 21, 29, 37].map((x) => (
        <rect key={x} x={x} y="17" width="6" height="8" rx="1.5" fill="none" stroke={LINE} strokeWidth="1.4" />
      ))}
      <rect x="37" y="17" width="6" height="8" rx="1.5" fill={ACCENT} />
    </svg>
  )
}

export function StepPhoneArt() {
  return (
    <svg width="56" height="48" viewBox="0 0 56 48" aria-hidden>
      <rect x="17" y="3" width="22" height="42" rx="5" fill={PAPER} stroke={INK} strokeWidth="1.6" />
      <rect x="24" y="6.5" width="8" height="1.6" rx="0.8" fill={INK} />
      {[20.5, 25.5, 30.5].map((x) => (
        <rect key={x} x={x} y="18" width="4" height="6" rx="1" fill="none" stroke={LINE} strokeWidth="1.2" />
      ))}
      <path d="M22 33h12" stroke={ACCENT} strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

/** Success: a terracotta disc with a check that draws itself. */
export function DoneArt({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" aria-hidden className="animate-stamp">
      <circle cx="28" cy="28" r="26" fill={ACCENT} />
      <path className="draw-path" d="M17 29l7 7 15-16" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
