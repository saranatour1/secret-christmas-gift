// Tests for when visitors' days start, a plain function in the backend.
// They live here, not in convex/, so Convex doesn't try to deploy them.
import { describe, expect, it } from 'vite-plus/test'

import { DAY, windowStart } from '../../convex/daily'

describe('windowStart', () => {
  const now = Date.UTC(2026, 11, 1, 23, 30)

  it('starts days at the visitor’s local midnight', () => {
    const tokyoMidnight = Date.UTC(2026, 11, 1, 15) // 00:00 on Dec 2 in Tokyo
    expect(windowStart(tokyoMidnight, now)).toBe(tokyoMidnight)
    const laMidnight = Date.UTC(2026, 11, 1, 8) // 00:00 on Dec 1 in Los Angeles
    expect(windowStart(laMidnight, now)).toBe(laMidnight)
  })

  it('falls back to midnight UTC for a value that can’t be today’s midnight', () => {
    const utcMidnight = Date.UTC(2026, 11, 1)
    expect(windowStart(now + 1000, now)).toBe(utcMidnight)
    expect(windowStart(now - 2 * DAY, now)).toBe(utcMidnight)
    expect(windowStart(Number.NaN, now)).toBe(utcMidnight)
  })
})
