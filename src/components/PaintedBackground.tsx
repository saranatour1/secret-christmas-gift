import { useEffect, useState } from 'react'

import type { Background } from '../gifts/backgrounds'

/**
 * The painting behind the page. A new painting fades in over the last one
 * once it has loaded.
 */
export function PaintedBackground({ background }: { background?: Background }) {
  const [shown, setShown] = useState<Array<Background>>([])

  useEffect(() => {
    if (!background) return
    let live = true
    const image = new Image()
    image.src = background.url
    void image
      .decode()
      .catch(() => undefined)
      .then(() => {
        if (!live) return
        setShown((s) => [
          ...s.filter((b) => b.key !== background.key).slice(-1),
          background,
        ])
      })
    return () => {
      live = false
    }
  }, [background])

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0">
      {shown.map((b, i) => (
        <div
          key={b.key}
          className="painting-in absolute inset-0"
          // Once the newest painting is in, the one under it can go.
          onAnimationEnd={() => {
            if (i === shown.length - 1) setShown([b])
          }}
        >
          <img
            src={b.url}
            alt=""
            className="block size-full object-cover"
            style={{ objectPosition: b.position }}
          />
        </div>
      ))}
    </div>
  )
}
