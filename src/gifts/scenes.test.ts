import { describe, expect, it } from 'vite-plus/test'

import { SCENES, pickScene, timeOfDay } from './scenes'

describe('timeOfDay', () => {
  it.each([
    [0, 'night'],
    [4, 'night'],
    [5, 'morning'],
    [10, 'morning'],
    [11, 'midday'],
    [16, 'midday'],
    [17, 'night'],
    [23, 'night'],
  ])('hour %i is %s', (hour, time) => {
    expect(timeOfDay(hour)).toBe(time)
  })
})

describe('pickScene', () => {
  it('has scenes for every time of day', () => {
    for (const time of ['morning', 'midday', 'night'] as const) {
      expect(SCENES.filter((s) => s.time === time).length).toBeGreaterThan(1)
    }
  })

  it('picks a scene for the time of day', () => {
    for (const time of ['morning', 'midday', 'night'] as const) {
      expect(pickScene(time).time).toBe(time)
    }
  })

  it('never picks the same scene twice in a row', () => {
    let scene = pickScene('night')
    for (let i = 0; i < 20; i++) {
      const next = pickScene('night', scene.key)
      expect(next.key).not.toBe(scene.key)
      scene = next
    }
  })
})
