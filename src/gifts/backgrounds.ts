// Paintings behind the page: daisies, blue flowers, cats and ducklings, in a
// soft, warm, storybook style. Painted by scripts/paint/paint.ts.
import autumnPaw from '../assets/backgrounds/autumn-paw.webp?url'
import blueFlowers from '../assets/backgrounds/blue-flowers.webp?url'
import duckling from '../assets/backgrounds/duckling.webp?url'
import frogHatDuckling from '../assets/backgrounds/frog-hat-duckling.webp?url'
import mountainCat from '../assets/backgrounds/mountain-cat.webp?url'
import peekingKitten from '../assets/backgrounds/peeking-kitten.webp?url'
import pinkDaisies from '../assets/backgrounds/pink-daisies.webp?url'
import sleepyCat from '../assets/backgrounds/sleepy-cat.webp?url'
import snowCat from '../assets/backgrounds/snow-cat.webp?url'
import sunbathingCat from '../assets/backgrounds/sunbathing-cat.webp?url'
import whiteDaisies from '../assets/backgrounds/white-daisies.webp?url'

export type Background = {
  key: string
  url: string
  /**
   * The CSS `object-position` that keeps the painting's subject in view when
   * the screen crops it.
   */
  position: string
}

export const BACKGROUNDS: ReadonlyArray<Background> = [
  {
    key: 'white-daisies',
    url: whiteDaisies,
    position: '50% 55%',
  },
  {
    key: 'pink-daisies',
    url: pinkDaisies,
    position: '50% 50%',
  },
  {
    key: 'blue-flowers',
    url: blueFlowers,
    position: '50% 50%',
  },
  {
    key: 'sleepy-cat',
    url: sleepyCat,
    position: '60% 62%',
  },
  {
    key: 'sunbathing-cat',
    url: sunbathingCat,
    position: '68% 45%',
  },
  {
    key: 'mountain-cat',
    url: mountainCat,
    position: '30% 64%',
  },
  {
    key: 'snow-cat',
    url: snowCat,
    position: '78% 62%',
  },
  {
    key: 'autumn-paw',
    url: autumnPaw,
    position: '50% 45%',
  },
  {
    key: 'peeking-kitten',
    url: peekingKitten,
    position: '40% 20%',
  },
  {
    key: 'duckling',
    url: duckling,
    position: '50% 42%',
  },
  {
    key: 'frog-hat-duckling',
    url: frogHatDuckling,
    position: '42% 44%',
  },
]

/** A random background, other than the one with key `not`. */
export function pickBackground(
  not?: string,
  random: () => number = Math.random,
): Background {
  const choices = BACKGROUNDS.filter((b) => b.key !== not)
  return choices[Math.floor(random() * choices.length)]
}
