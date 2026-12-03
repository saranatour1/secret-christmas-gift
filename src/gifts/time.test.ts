import { describe, expect, it } from 'vite-plus/test'

import { timeOfDay } from './time'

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
