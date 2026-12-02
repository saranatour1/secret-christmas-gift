// Photos behind the page, each with its depth map for the parallax. Made with
// scripts/add-background.ts, which crops a photo, gives it the app's soft,
// warm look, and works out the depth map.
import autumnPawDepth from '../assets/backgrounds/autumn-paw.depth.png?url'
import autumnPaw from '../assets/backgrounds/autumn-paw.webp?url'
import blueFlowersDepth from '../assets/backgrounds/blue-flowers.depth.png?url'
import blueFlowers from '../assets/backgrounds/blue-flowers.webp?url'
import ducklingDepth from '../assets/backgrounds/duckling.depth.png?url'
import duckling from '../assets/backgrounds/duckling.webp?url'
import frogHatDucklingDepth from '../assets/backgrounds/frog-hat-duckling.depth.png?url'
import frogHatDuckling from '../assets/backgrounds/frog-hat-duckling.webp?url'
import mountainCatDepth from '../assets/backgrounds/mountain-cat.depth.png?url'
import mountainCat from '../assets/backgrounds/mountain-cat.webp?url'
import peekingKittenDepth from '../assets/backgrounds/peeking-kitten.depth.png?url'
import peekingKitten from '../assets/backgrounds/peeking-kitten.webp?url'
import pinkDaisiesDepth from '../assets/backgrounds/pink-daisies.depth.png?url'
import pinkDaisies from '../assets/backgrounds/pink-daisies.webp?url'
import sleepyCatDepth from '../assets/backgrounds/sleepy-cat.depth.png?url'
import sleepyCat from '../assets/backgrounds/sleepy-cat.webp?url'
import snowCatDepth from '../assets/backgrounds/snow-cat.depth.png?url'
import snowCat from '../assets/backgrounds/snow-cat.webp?url'
import sunbathingCatDepth from '../assets/backgrounds/sunbathing-cat.depth.png?url'
import sunbathingCat from '../assets/backgrounds/sunbathing-cat.webp?url'
import whiteDaisiesDepth from '../assets/backgrounds/white-daisies.depth.png?url'
import whiteDaisies from '../assets/backgrounds/white-daisies.webp?url'

export type Background = {
  key: string
  url: string
  /** Grayscale, nearer is brighter. */
  depthUrl: string
  /**
   * The CSS `object-position` that keeps the photo's subject in view when the
   * screen crops it.
   */
  position: string
}

export const BACKGROUNDS: ReadonlyArray<Background> = [
  {
    key: 'white-daisies',
    url: whiteDaisies,
    depthUrl: whiteDaisiesDepth,
    position: '50% 55%',
  },
  {
    key: 'pink-daisies',
    url: pinkDaisies,
    depthUrl: pinkDaisiesDepth,
    position: '50% 50%',
  },
  {
    key: 'blue-flowers',
    url: blueFlowers,
    depthUrl: blueFlowersDepth,
    position: '50% 50%',
  },
  {
    key: 'sleepy-cat',
    url: sleepyCat,
    depthUrl: sleepyCatDepth,
    position: '60% 62%',
  },
  {
    key: 'sunbathing-cat',
    url: sunbathingCat,
    depthUrl: sunbathingCatDepth,
    position: '68% 45%',
  },
  {
    key: 'mountain-cat',
    url: mountainCat,
    depthUrl: mountainCatDepth,
    position: '35% 62%',
  },
  {
    key: 'snow-cat',
    url: snowCat,
    depthUrl: snowCatDepth,
    position: '75% 60%',
  },
  {
    key: 'autumn-paw',
    url: autumnPaw,
    depthUrl: autumnPawDepth,
    position: '50% 55%',
  },
  {
    key: 'peeking-kitten',
    url: peekingKitten,
    depthUrl: peekingKittenDepth,
    position: '40% 30%',
  },
  {
    key: 'duckling',
    url: duckling,
    depthUrl: ducklingDepth,
    position: '50% 45%',
  },
  {
    key: 'frog-hat-duckling',
    url: frogHatDuckling,
    depthUrl: frogHatDucklingDepth,
    position: '50% 50%',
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
