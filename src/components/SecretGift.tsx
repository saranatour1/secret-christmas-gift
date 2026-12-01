import { useEffect, useRef, useState } from 'react'
import type { AnimationEvent, CSSProperties } from 'react'

import { openGift } from '../gifts'
import type { Gift } from '../gifts'
import { loadParallax } from '../gifts/parallax'
import { NoteForm } from './NoteForm'
import { themeFromImage } from '../gifts/theme'
import type { Theme } from '../gifts/theme'

/** A gift from the visitor's deck, with what the reveal needs already loaded. */
type Opened = {
  gift: Gift
  /** Width / height of an image gift, once it has loaded. */
  aspectRatio?: number
  /** Colors from an image gift, for the page and card. */
  theme?: Theme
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

  // The gift is fetched on tap, in the browser, so the server-rendered page is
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
    const [opened] = await Promise.all([prepare(!reduceMotion), lidOff])
    setState({ phase: 'open', opened })
  }

  function handleAnimationEnd(event: AnimationEvent) {
    if (event.animationName === 'gift-lid-off') lidOffRef.current?.()
  }

  const theme = state.phase === 'open' ? state.opened.theme : undefined

  return (
    <main
      className="gift-page snowfall flex min-h-screen flex-col items-center justify-center px-4 py-16 text-center"
      style={themeStyle(theme)}
    >
      {state.phase === 'open' ? (
        <>
          <div
            ref={revealRef}
            tabIndex={-1}
            className="gift-reveal w-full max-w-lg rounded-3xl bg-(--card) p-6 text-(--ink) shadow-2xl outline-none sm:p-10"
          >
            <p className="text-sm font-semibold tracking-widest text-(--accent) uppercase">
              Your secret gift
            </p>
            <Reveal opened={state.opened} />
          </div>
          <NoteForm />
        </>
      ) : (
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
      )}
    </main>
  )
}

function Reveal({ opened }: { opened: Opened }) {
  const { gift, aspectRatio, parallax } = opened
  if (gift.kind === 'message') {
    // Long notes get a smaller size, so they still fit the card.
    const size =
      gift.text.length > 120 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
    return (
      <>
        <p className={`mt-6 leading-snug font-semibold text-balance ${size}`}>
          {gift.text}
        </p>
        {gift.fromVisitor && (
          <p className="mt-4 text-sm text-(--ink)/75">
            Written by someone who was here before you.
          </p>
        )}
      </>
    )
  }
  // crossOrigin lets the page read the picture's pixels, for its colors and
  // depth, from the copy already loaded in prepare().
  return parallax ? (
    <img-auto-parallax
      src={gift.url}
      alt={gift.alt}
      crossOrigin="anonymous"
      idle="sway"
      className="mx-auto mt-6 block overflow-hidden rounded-2xl"
      style={pictureSize(aspectRatio)}
    />
  ) : (
    <img
      src={gift.url}
      alt={gift.alt}
      crossOrigin="anonymous"
      className="mx-auto mt-6 block rounded-2xl"
      style={pictureSize(aspectRatio)}
    />
  )
}

async function prepare(motion: boolean): Promise<Opened> {
  const gift = await openGift()
  if (gift.kind === 'message') return { gift, parallax: false }
  const [picture, parallax] = await Promise.all([
    loadPicture(gift.url),
    // The parallax effect is motion, so it's skipped for reduced motion.
    motion ? loadParallax() : false,
  ])
  return { gift, ...picture, parallax }
}

/** Loads a picture and reads its size and colors. Empty if it fails to load. */
async function loadPicture(
  src: string,
): Promise<{ aspectRatio?: number; theme?: Theme }> {
  const picture = new Image()
  picture.crossOrigin = 'anonymous'
  picture.src = src
  try {
    await picture.decode()
  } catch {
    return {}
  }
  return {
    aspectRatio: picture.naturalWidth / picture.naturalHeight,
    theme: themeFromImage(picture),
  }
}

/** As wide as the card allows, but never taller than 60% of the screen. */
function pictureSize(aspectRatio: number | undefined): CSSProperties {
  if (!aspectRatio) return { maxWidth: '100%' }
  return { aspectRatio, width: `min(100%, ${60 * aspectRatio}vh)` }
}

function themeStyle(theme: Theme | undefined) {
  if (!theme) return undefined
  return {
    '--page': theme.page,
    '--card': theme.card,
    '--ink': theme.ink,
    '--accent': theme.accent,
    // The warm glow at the bottom of the page, in the card's color instead.
    '--glow': 'color-mix(in srgb, var(--card) 16%, transparent)',
  } as CSSProperties
}
