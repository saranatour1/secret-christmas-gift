import { useEffect, useRef } from 'react'
import type { PointerEvent } from 'react'

import { createGlass } from '../gifts/glass'
import type { Glass } from '../gifts/glass'

/** The note's typeface, as a CSS font family list. */
const NOTE_FONT = '"Shantell Sans", system-ui, sans-serif'

/**
 * A frosty window with the note written behind it, in a wooden frame. Wipe
 * it to read the note. `clear` clears the whole pane, and setting it back
 * lets the frost return. The note itself is read out by the parent, since
 * the canvas is only a picture.
 */
export function FrostyWindow({
  text,
  sceneUrl,
  clear,
}: {
  text: string
  sceneUrl: string
  clear: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const glass = useRef<Glass | null>(null)
  const startClear = useRef(clear)
  const shown = useRef(clear)

  useEffect(() => {
    if (!canvas.current) return
    const g = createGlass(canvas.current, {
      src: sceneUrl,
      text,
      font: NOTE_FONT,
      start: startClear.current ? 'clear' : 'fogged',
    })
    glass.current = g
    return () => {
      g.destroy()
      glass.current = null
    }
  }, [text, sceneUrl])

  useEffect(() => {
    if (shown.current === clear) return
    shown.current = clear
    if (clear) glass.current?.show()
    else glass.current?.hide()
  }, [clear])

  function at(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    return [e.clientX - box.left, e.clientY - box.top] as const
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    glass.current?.press(...at(e))
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    glass.current?.move(...at(e))
  }

  function onPointerUp() {
    glass.current?.release()
  }

  return (
    <div className="col-span-full rounded-2xl bg-linear-to-b from-[#8a5636] to-[#6b3f26] p-[9px] shadow-[inset_0_1px_0_rgb(255_220_180/0.35),0_2px_4px_rgb(30_12_4/0.3)]">
      <div
        className="pane relative h-[290px] overflow-hidden rounded-[9px] bg-[#4a3326]"
        role="img"
        aria-label="A frosty window with the note behind it. Wipe it to read, or press Show note."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onLostPointerCapture={onPointerUp}
      >
        <canvas ref={canvas} aria-hidden="true" className="block size-full" />
      </div>
    </div>
  )
}
