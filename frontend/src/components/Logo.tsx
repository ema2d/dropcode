/** The Dropcode mark: a ticket stub with two notches, a file dropping into it. */
export function LogoMark({ size = 26, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={`${size / 16}rem`} height={`${size / 16}rem`} viewBox="0 0 26 26" aria-hidden className={className}>
      <path
        d="M3 6.5A3.5 3.5 0 0 1 6.5 3h13A3.5 3.5 0 0 1 23 6.5V10a3 3 0 0 0 0 6v3.5a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 3 19.5V16a3 3 0 0 0 0-6z"
        fill="var(--color-accent)"
      />
      <path d="M13 7.5v8M9.6 12.3l3.4 3.4 3.4-3.4" fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9.5 19h7" stroke="var(--color-ink)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export function Logo() {
  return (
    <span className="flex items-center gap-2 md:gap-2.5" dir="ltr">
      <LogoMark size={30} className="md:size-9" />
      <span className="text-[1.375rem] font-bold tracking-tight md:text-[1.625rem]">dropcode</span>
    </span>
  )
}
