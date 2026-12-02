import middayCocoa from '../assets/scenes/midday-cocoa.svg?url'
import middaySkating from '../assets/scenes/midday-skating.svg?url'
import morningSledding from '../assets/scenes/morning-sledding.svg?url'
import morningSnowman from '../assets/scenes/morning-snowman.svg?url'
import nightLanternWalk from '../assets/scenes/night-lantern-walk.svg?url'
import nightTreeLights from '../assets/scenes/night-tree-lights.svg?url'

export type TimeOfDay = 'morning' | 'midday' | 'night'

/** A picture of something people do at one time of day. */
export type Scene = {
  key: string
  time: TimeOfDay
  label: string
  url: string
  alt: string
}

export const SCENES: ReadonlyArray<Scene> = [
  {
    key: 'snowman',
    time: 'morning',
    label: 'Morning: snowman',
    url: morningSnowman,
    alt: 'A child rolling a big snowball over to a half-built snowman',
  },
  {
    key: 'sledding',
    time: 'morning',
    label: 'Morning: sledding',
    url: morningSledding,
    alt: 'Two friends cheering as they sled down a snowy hill',
  },
  {
    key: 'skating',
    time: 'midday',
    label: 'Midday: skating',
    url: middaySkating,
    alt: 'Two friends holding hands, skating across a frozen pond',
  },
  {
    key: 'cocoa',
    time: 'midday',
    label: 'Midday: cocoa break',
    url: middayCocoa,
    alt: 'Two friends on a bench with mugs of cocoa under a striped stand',
  },
  {
    key: 'lights',
    time: 'night',
    label: 'Night: tree lights',
    url: nightTreeLights,
    alt: 'A child on a stool hanging an ornament while a friend brings the lights',
  },
  {
    key: 'lantern',
    time: 'night',
    label: 'Night: lantern walk',
    url: nightLanternWalk,
    alt: 'Two friends walking hand in hand with lanterns under the moon',
  },
]

/** Morning from 5 to 11, midday from 11 to 17, night the rest. */
export function timeOfDay(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 17) return 'midday'
  return 'night'
}

/**
 * A random scene for this time of day, other than the one with key `not`
 * when there's another to choose.
 */
export function pickScene(
  time: TimeOfDay,
  not?: string,
  random: () => number = Math.random,
): Scene {
  const pool = SCENES.filter((s) => s.time === time)
  const choices = pool.length > 1 ? pool.filter((s) => s.key !== not) : pool
  return choices[Math.floor(random() * choices.length)]
}
