import { Button } from '@ui-sdk/react/button'
import { useEffect, useRef } from 'react'

import { OPEN_MS, drawPresent } from '../gifts/present'

/** The ribbon's color, as #rrggbb. */
const RIBBON = '#c8432f'

/**
 * The wrapped present, drawn on a canvas. While `opening`, it wiggles and its
 * lid lifts off; `onOpened` is called when that's done. With reduced motion,
 * it's called straight away.
 */
export function Present({
  opening,
  onOpen,
  onOpened,
}: {
  opening: boolean
  onOpen: () => void
  onOpened: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const opened = useRef(onOpened)

  useEffect(() => {
    opened.current = onOpened
  }, [onOpened])

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    if (!opening) {
      drawPresent(el, RIBBON)
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      opened.current()
      return
    }
    const start = performance.now()
    let raf = requestAnimationFrame(function tick(now) {
      const t = now - start
      drawPresent(el, RIBBON, t)
      if (t < OPEN_MS) raf = requestAnimationFrame(tick)
      else opened.current()
    })
    return () => cancelAnimationFrame(raf)
  }, [opening])

  return (
    <Button
      className="present relative self-center"
      aria-label="Open your gift"
      onClick={onOpen}
    >
      <canvas
        ref={canvas}
        width={480}
        height={480}
        aria-hidden="true"
        className="block size-[260px] short:max-lg:size-[220px] lg:size-[300px]"
      />
    </Button>
  )
}
