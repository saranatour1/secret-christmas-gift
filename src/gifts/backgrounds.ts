// The painting behind the page: a snowy winter night under a warm street
// lamp, painted by Claude Opus as HTML and drawn into a canvas by
// scripts/backgrounds.ts.
import winterNight from '../assets/backgrounds/winter-night.webp?url'

export type Background = {
  key: string
  url: string
  /**
   * The CSS `object-position` that keeps the painting's street lamp in view
   * when the screen crops it.
   */
  position: string
}

export const BACKGROUNDS: ReadonlyArray<Background> = [
  { key: 'winter-night', url: winterNight, position: '32% 50%' },
]

/**
 * A random background, other than the one with key `not` while there is
 * another to pick.
 */
export function pickBackground(
  not?: string,
  random: () => number = Math.random,
): Background {
  const others = BACKGROUNDS.filter((b) => b.key !== not)
  const choices = others.length ? others : BACKGROUNDS
  return choices[Math.floor(random() * choices.length)]
}
