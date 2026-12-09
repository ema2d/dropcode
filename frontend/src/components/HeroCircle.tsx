import type { DragEvent, ReactNode } from 'react'

/**
 * The big circle in the middle of the home page: an arrow that keeps lifting off (send) or
 * landing (receive), a ring spreading out, and the word under it. As a button it opens the file picker.
 */
export function HeroCircle({
  direction,
  label,
  hint,
  onClick,
  onFiles,
  dragging = false,
  onDragState,
}: {
  direction: 'up' | 'down'
  label?: string
  hint: ReactNode
  onClick?: () => void
  onFiles?: (files: FileList) => void
  dragging?: boolean
  onDragState?: (dragging: boolean) => void
}) {
  const circle = (
    <span
      className={`relative grid size-40 place-items-center rounded-full bg-ink text-paper transition-transform duration-300 sm:size-48 lg:size-52 ${
        dragging ? 'scale-105' : 'group-hover:scale-[1.04]'
      }`}
    >
      <span aria-hidden className={`absolute inset-0 rounded-full border-2 ${dragging ? 'border-accent' : 'animate-ring border-accent'}`} />
      <span aria-hidden className="absolute inset-0 rounded-full border-2 border-accent opacity-0 [animation-delay:1.2s] animate-ring" />
      <svg
        aria-hidden
        width="4rem"
        height="4rem"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={direction === 'up' ? 'animate-lift' : 'animate-sink'}
      >
        {direction === 'up' ? <path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" /> : <path d="M12 5v14M5.5 12.5L12 19l6.5-6.5" />}
      </svg>
    </span>
  )
  const text = (
    <>
      {label && <span className="mt-10 block text-4xl font-bold sm:text-5xl">{label}</span>}
      <span className={`block text-muted ${label ? 'mt-3 text-sm sm:text-base' : 'mt-10 text-base font-medium sm:text-lg'}`}>{hint}</span>
    </>
  )

  if (!onClick) {
    return (
      <div className="flex flex-col items-center text-center">
        {circle}
        {text}
      </div>
    )
  }

  const drop = (e: DragEvent) => {
    e.preventDefault()
    onDragState?.(false)
    if (e.dataTransfer.files.length) onFiles?.(e.dataTransfer.files)
  }

  return (
    <button
      type="button"
      onClick={onClick}
      onDragOver={(e) => {
        e.preventDefault()
        onDragState?.(true)
      }}
      onDragLeave={() => onDragState?.(false)}
      onDrop={drop}
      className="group mx-auto flex flex-col items-center rounded-[2rem] p-4 text-center"
    >
      {circle}
      {text}
    </button>
  )
}
