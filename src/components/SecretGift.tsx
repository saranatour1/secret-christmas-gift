import { useEffect, useRef, useState } from 'react'
import type { AnimationEvent, CSSProperties } from 'react'

import { pickGift } from '../gifts'
import type { Gift } from '../gifts'
import { loadParallax } from '../gifts/parallax'

/** A picked gift, with what the reveal needs already loaded. */
type Opened = {
  gift: Gift
  /** Width / height of an image gift, once it has loaded. */
  aspectRatio?: number
  /** Whether to show an image gift with the depth parallax effect. */
  parallax: boolean
}

type State =
  | { phase: 'wrapped' }
  | { phase: 'opening' }
  | { phase: 'open'; opened: Opened }

export function SecretGift() {
  const [state, setState] = useState<State>({ phase: 'wrapped' })
  const revealRef = useRef<HTMLDivElement>(null)
  const lidOffRef = useRef<() => void>(undefined)

  useEffect(() => {
    if (state.phase === 'open') revealRef.current?.focus()
  }, [state.phase])

  // The gift is picked on tap, in the browser, so the server-rendered page is
  // always the same wrapped present. Everything the reveal needs loads while
  // the lid comes off.
  async function unwrap() {
    if (state.phase !== 'wrapped') return
    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    setState({ phase: 'opening' })
    const lidOff = reduceMotion
      ? Promise.resolve()
      : new Promise<void>((resolve) => (lidOffRef.current = resolve))
    const [opened] = await Promise.all([
      prepare(pickGift(), !reduceMotion),
      lidOff,
    ])
    setState({ phase: 'open', opened })
  }

  function handleAnimationEnd(event: AnimationEvent) {
    if (event.animationName === 'gift-lid-off') lidOffRef.current?.()
  }

  if (state.phase === 'open') {
    const { gift, aspectRatio, parallax } = state.opened
    return (
      <div
        ref={revealRef}
        tabIndex={-1}
        className="gift-reveal w-full max-w-lg rounded-3xl bg-cream p-6 text-ink shadow-2xl outline-none sm:p-10"
      >
        <p className="text-sm font-semibold tracking-widest text-berry uppercase">
          Your secret gift
        </p>
        {gift.kind === 'message' ? (
          <p className="mt-6 text-3xl leading-snug font-semibold text-balance sm:text-4xl">
            {gift.text}
          </p>
        ) : parallax ? (
          <img-auto-parallax
            src={gift.src}
            alt={gift.alt}
            idle="sway"
            className="mx-auto mt-6 block overflow-hidden rounded-2xl"
            style={pictureSize(aspectRatio)}
          />
        ) : (
          <img
            src={gift.src}
            alt={gift.alt}
            className="mx-auto mt-6 block rounded-2xl"
            style={pictureSize(aspectRatio)}
          />
        )}
      </div>
    )
  }

  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
        Someone left you a gift
      </h1>
      <p className="mt-4 text-lg text-frost">
        It's wrapped and waiting. Tap the present to open it.
      </p>
      <button
        type="button"
        onClick={unwrap}
        onAnimationEnd={handleAnimationEnd}
        aria-label="Open your gift"
        data-phase={state.phase}
        className="gift mt-14"
      >
        <span className="gift-lid">
          <span className="gift-bow" />
        </span>
        <span className="gift-body" />
      </button>
    </>
  )
}

async function prepare(gift: Gift, motion: boolean): Promise<Opened> {
  if (gift.kind === 'message') return { gift, parallax: false }
  const [aspectRatio, parallax] = await Promise.all([
    measure(gift.src),
    // The parallax effect is motion, so it's skipped for reduced motion.
    motion ? loadParallax() : false,
  ])
  return { gift, aspectRatio, parallax }
}

/** Loads a picture and resolves its width / height, or undefined if it fails. */
function measure(src: string): Promise<number | undefined> {
  const picture = new Image()
  picture.src = src
  return picture.decode().then(
    () => picture.naturalWidth / picture.naturalHeight,
    () => undefined,
  )
}

/** As wide as the card allows, but never taller than 60% of the screen. */
function pictureSize(aspectRatio: number | undefined): CSSProperties {
  if (!aspectRatio) return { maxWidth: '100%' }
  return { aspectRatio, width: `min(100%, ${60 * aspectRatio}vh)` }
}
