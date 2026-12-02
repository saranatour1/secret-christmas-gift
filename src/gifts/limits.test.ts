// Tests for the backend's plain functions: when days start, and dealing.
// They live here, not in convex/, so Convex doesn't try to deploy them.
import { describe, expect, it } from 'vite-plus/test'

import { DAY, windowStart } from '../../convex/daily'
import { deal } from '../../convex/deck'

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

describe('deal', () => {
  const key = (card: string) => card

  function dealAll(pool: Array<string>, times: number, random = seeded(1)) {
    let deck = { upcoming: [] as Array<string>, seen: [] as Array<string> }
    const dealt: Array<string> = []
    for (let i = 0; i < times; i++) {
      const next = deal(deck, pool, key, random)
      if (!next) break
      dealt.push(next.next)
      deck = next
    }
    return { dealt, deck }
  }

  it('deals every card once before any repeats', () => {
    const pool = ['a', 'b', 'c', 'd', 'e']
    const { dealt } = dealAll(pool, 5)
    expect([...dealt].sort()).toEqual(pool)
  })

  it('never starts a new round with the last card dealt', () => {
    const pool = ['a', 'b', 'c']
    for (let seed = 1; seed < 40; seed++) {
      const { dealt } = dealAll(pool, 9, seeded(seed))
      for (let i = 1; i < dealt.length; i++) {
        expect(dealt[i]).not.toBe(dealt[i - 1])
      }
    }
  })

  it('drops cards that left the pool and adds new ones', () => {
    const { deck } = dealAll(['a', 'b', 'c'], 1)
    const rest: Array<string> = []
    let current = deck
    for (let i = 0; i < 3; i++) {
      const next = deal(current, ['b', 'c', 'new'], key, seeded(7))
      if (!next) break
      rest.push(next.next)
      current = next
    }
    expect(rest).not.toContain('a')
    expect(rest).toContain('new')
  })

  it('deals nothing from an empty pool', () => {
    expect(deal({ upcoming: [], seen: [] }, [], key)).toBeUndefined()
  })
})
