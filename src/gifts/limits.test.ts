// Tests for the backend's daily limits and dealing, which are plain functions.
// They live here, not in convex/, so Convex doesn't try to deploy them.
import { describe, expect, it } from 'vite-plus/test'

import { dayIn, isTimeZone, usageOn } from '../../convex/daily'
import { deal } from '../../convex/deck'

/** A repeatable stand-in for Math.random. */
function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

describe('dayIn', () => {
  const lateEvening = Date.UTC(2026, 11, 1, 23, 30)

  it('is the date in the visitor’s own time zone', () => {
    expect(dayIn('UTC', lateEvening)).toBe('2026-12-01')
    expect(dayIn('Asia/Tokyo', lateEvening)).toBe('2026-12-02')
    expect(dayIn('America/Los_Angeles', lateEvening)).toBe('2026-12-01')
  })

  it('falls back to UTC for an unknown time zone', () => {
    expect(isTimeZone('Not/AZone')).toBe(false)
    expect(dayIn('Not/AZone', lateEvening)).toBe('2026-12-01')
  })
})

describe('usageOn', () => {
  it('keeps today’s counts', () => {
    const saved = { day: '2026-12-01', opened: 2, sent: 1 }
    expect(usageOn(saved, '2026-12-01')).toEqual(saved)
  })

  it('starts a new day at zero', () => {
    const saved = { day: '2026-11-30', opened: 3, sent: 3 }
    expect(usageOn(saved, '2026-12-01')).toEqual({
      day: '2026-12-01',
      opened: 0,
      sent: 0,
    })
    expect(usageOn(null, '2026-12-01').opened).toBe(0)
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
