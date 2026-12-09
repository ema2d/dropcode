/**
 * Dropcode's own small drawings: paper, ink and the terracotta accent.
 * They explain what happens (a file goes into a ticket, a code comes out); nothing is decoration only.
 */
const INK = 'var(--color-ink)'
const PAPER = 'var(--color-card)'
const ACCENT = 'var(--color-accent)'

/** A file hovering over a ticket slot. `active` drops it in (drag over / file chosen). */
export function DropArt({ active = false }: { active?: boolean }) {
  return (
    <svg width="6rem" height="4.875rem" viewBox="0 0 96 78" aria-hidden>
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

/** Success: a terracotta disc with a check that draws itself. */
export function DoneArt({ size = 56 }: { size?: number }) {
  return (
    <svg width={`${size / 16}rem`} height={`${size / 16}rem`} viewBox="0 0 56 56" aria-hidden className="animate-stamp">
      <circle cx="28" cy="28" r="26" fill={ACCENT} />
      <path className="draw-path" d="M17 29l7 7 15-16" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
