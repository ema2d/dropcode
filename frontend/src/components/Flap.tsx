import { useEffect, useState } from 'react'
import { CODE_ALPHABET } from '../lib/share-code'

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * One split-flap tile, like a departures board: it riffles through a few letters and
 * lands on `char`. Tiles further along start later, so the code settles left to right.
 */
function FlapTile({ char, index, accent }: { char: string; index: number; accent: boolean }) {
  const reduced = prefersReducedMotion()
  const [shown, setShown] = useState(reduced ? char : CODE_ALPHABET[(index * 7) % CODE_ALPHABET.length])
  const [flip, setFlip] = useState(0)

  useEffect(() => {
    if (reduced) {
      setShown(char)
      return
    }
    const flips = 6 + index * 2
    let count = 0
    let timer: ReturnType<typeof setInterval> | undefined
    const start = setTimeout(() => {
      timer = setInterval(() => {
        count++
        setFlip(count)
        if (count >= flips) {
          setShown(char)
          clearInterval(timer)
        } else {
          setShown(CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)])
        }
      }, 55)
    }, 180 + index * 60)
    return () => {
      clearTimeout(start)
      clearInterval(timer)
    }
  }, [char, index, reduced])

  return (
    <span
      aria-hidden
      className={`relative grid aspect-[4/5] w-full min-w-0 max-w-[4.5rem] flex-1 place-items-center overflow-hidden rounded-lg font-mono text-[clamp(1.6rem,7.5vw,2.4rem)] font-semibold ${
        accent ? 'bg-accent text-[#17140f]' : 'bg-ink text-paper'
      }`}
    >
      <span key={flip} className="animate-flap origin-bottom">
        {shown}
      </span>
      {/* the split between the two flaps */}
      <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/45" />
    </span>
  )
}

/** The whole code as a departures-board row. Screen readers get the final code once. */
export function FlapCode({ code, testId }: { code: string; testId?: string }) {
  return (
    <p dir="ltr" className="flex w-full justify-center gap-1.5 sm:gap-2">
      {/* the real code for screen readers, copy-paste and tests; the tiles are decoration */}
      <span className="sr-only" data-testid={testId}>
        {code}
      </span>
      {code.split('').map((ch, i) => (
        <FlapTile key={`${code}-${i}`} char={ch} index={i} accent={i === code.length - 1} />
      ))}
    </p>
  )
}
