import { useEffect, useState } from 'react'

import type { Background } from '../gifts/backgrounds'
import { loadParallax } from '../gifts/parallax'

/** How far the photo moves, as a fraction of its height. */
const STRENGTH = 0.035
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

/**
 * The photo behind the page. With WebGPU, it moves a little with the pointer
 * or the phone's tilt, and sways when nobody is touching it, using its
 * precomputed depth map. A new photo fades in over the last one once it has
 * loaded.
 */
export function PhotoBackground({ background }: { background?: Background }) {
  const [parallax, setParallax] = useState<boolean>()
  const [still, setStill] = useState(false)
  const [shown, setShown] = useState<Array<Background>>([])

  useEffect(() => {
    let live = true
    void loadParallax().then((ok) => {
      if (live) setParallax(ok)
    })
    const query = window.matchMedia(REDUCED_MOTION)
    const update = () => setStill(query.matches)
    update()
    query.addEventListener('change', update)
    return () => {
      live = false
      query.removeEventListener('change', update)
    }
  }, [])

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

  if (parallax === undefined) return null

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0">
      {shown.map((b, i) => (
        <div
          key={b.key}
          className="photo-in absolute inset-0"
          // Once the newest photo is in, the one under it can go.
          onAnimationEnd={() => {
            if (i === shown.length - 1) setShown([b])
          }}
        >
          {parallax ? (
            <img-auto-parallax
              src={b.url}
              src-depth={b.depthUrl}
              alt=""
              strength={STRENGTH}
              trigger="page-hover gyro"
              idle="sway"
              disabled={still}
              className="block size-full object-cover"
              style={{ objectPosition: b.position }}
            />
          ) : (
            <img
              src={b.url}
              alt=""
              className="block size-full object-cover"
              style={{ objectPosition: b.position }}
            />
          )}
        </div>
      ))}
    </div>
  )
}
