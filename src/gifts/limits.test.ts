// Tests for the backend's plain functions: when days start, and choosing notes.
// They live here, not in convex/, so Convex doesn't try to deploy them.
import { describe, expect, it } from 'vite-plus/test'

import { DAY, windowStart } from '../../convex/daily'
import { RECENT_MAX, choose } from '../../convex/deck'

/** A repeatable stand-in for Math.random. */
function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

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

describe('choose', () => {
  const notes = (...ids: Array<string>) => ids.map((_id) => ({ _id }))

  /** Picks `times` notes in a row from `pool`, carrying the recent list. */
  function pickAll(pool: Array<{ _id: string }>, times: number, seed = 1) {
    const random = seeded(seed)
    let recent: Array<string> = []
    const picked: Array<string> = []
    for (let i = 0; i < times; i++) {
      const next = choose(pool, recent, random)
      if (!next) break
      picked.push(next.note._id)
      recent = next.recent
    }
    return { picked, recent }
  }

  it('gives every note once before any repeats', () => {
    const pool = notes('a', 'b', 'c', 'd', 'e')
    const { picked } = pickAll(pool, 5)
    expect([...picked].sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('never starts a new round with the last note given', () => {
    const pool = notes('a', 'b', 'c')
    for (let seed = 1; seed < 40; seed++) {
      const { picked } = pickAll(pool, 9, seed)
      for (let i = 1; i < picked.length; i++) {
        expect(picked[i]).not.toBe(picked[i - 1])
      }
    }
  })

  it('picks new notes once they appear', () => {
    const first = pickAll(notes('a', 'b'), 2)
    const next = choose(notes('a', 'b', 'new'), first.recent, seeded(3))
    expect(next?.note._id).toBe('new')
  })

  it('remembers at most RECENT_MAX notes', () => {
    const pool = notes(
      ...Array.from({ length: RECENT_MAX + 20 }, (_, i) => `n${i}`),
    )
    const { recent } = pickAll(pool, RECENT_MAX + 20)
    expect(recent).toHaveLength(RECENT_MAX)
  })

  it('picks nothing from an empty sample', () => {
    expect(choose([], ['a'])).toBeUndefined()
  })
})
