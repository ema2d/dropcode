import type { ButtonHTMLAttributes, ReactNode } from 'react'

/** The one main action of a screen: ink fill. While busy it shows the step and a progress line. */
export function PrimaryButton({
  busyLabel,
  progress,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { busyLabel?: string; progress?: number }) {
  const busy = busyLabel !== undefined
  return (
    <button
      type="button"
      {...props}
      aria-busy={busy || undefined}
      className={`relative h-14 w-full overflow-hidden rounded-2xl bg-ink text-[1.05rem] font-medium text-paper hover:bg-ink-soft disabled:bg-sunk disabled:text-muted ${className}`}
    >
      <span aria-live="polite" className={busy ? 'animate-pulse-soft' : undefined}>
        {busy ? busyLabel : children}
      </span>
      {busy && (
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-1 origin-left bg-accent transition-transform duration-200 rtl:origin-right"
          style={{ transform: `scaleX(${Math.max(0.04, progress ?? 0)})` }}
        />
      )}
    </button>
  )
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="animate-rise rounded-2xl bg-bad-soft px-4 py-3 text-sm leading-relaxed text-bad">
      {children}
    </p>
  )
}
