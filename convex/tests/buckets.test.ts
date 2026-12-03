// Every rate limit bucket, against the real Convex functions in convex-test.
import { convexTest } from 'convex-test'
import authTest from '@convex-dev/auth/test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import workpoolTest from '@convex-dev/workpool/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { api } from '../_generated/api'
import { DAY } from '../lib/daily'
import { rateLimiter } from '../lib/limits'
import schema from '../schema'

const modules = import.meta.glob('../**/*.ts')
const KEY = 'worker-key'
const HOUR = 60 * 60 * 1000
/** 00:00 on Dec 2 2026 in Tokyo, and 10:00 there, when the tests run. */
const tokyoMidnight = Date.UTC(2026, 11, 1, 15)
const localMidnight = tokyoMidnight

function setup() {
  const t = convexTest(schema, modules)
  authTest.registerCore(t)
  rateLimiterTest.register(t)
  workpoolTest.register(t, 'noteCheckPool')
  return t
}

type T = ReturnType<typeof setup>

async function visitor(t: T) {
  const { tokens } = await t.mutation(api.auth.signInAnonymously, { key: KEY })
  return t.withIdentity(authTest.sessionIdentity(tokens))
}

function limited(name: string) {
  return {
    data: { kind: 'RateLimited', name, retryAfter: expect.any(Number) },
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(tokyoMidnight + 10 * HOUR)
  vi.stubEnv('CONVEX_CLOUD_URL', 'https://test.convex.cloud')
  vi.stubEnv('SESSION_MINT_KEY', KEY)
  vi.stubEnv('IP_HASH_SALT', 'salt')
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('draw_session', () => {
  it('allows 3 gifts a day, until the visitor’s own midnight', async () => {
    const t = setup()
    const me = await visitor(t)
    for (let i = 0; i < 3; i++) {
      await me.mutation(api.api.gifts.openNext, { localMidnight })
    }
    const error = await me
      .mutation(api.api.gifts.openNext, { localMidnight })
      .catch((e: unknown) => e)
    expect(error).toMatchObject(limited('draw_session'))
    const { retryAfter } = (error as { data: { retryAfter: number } }).data
    expect(Math.abs(retryAfter - 14 * HOUR)).toBeLessThan(1000)
    const today = await me.query(api.api.gifts.today, { localMidnight })
    expect(today.giftsLeft).toBe(0)
    expect(Math.abs(today.nextGiftIn - 14 * HOUR)).toBeLessThan(1000)

    vi.setSystemTime(tokyoMidnight + DAY + 1)
    const tomorrow = tokyoMidnight + DAY
    const opened = await me.mutation(api.api.gifts.openNext, {
      localMidnight: tomorrow,
    })
    expect(opened.giftsLeft).toBe(2)
  })

  it('is per session', async () => {
    const t = setup()
    const me = await visitor(t)
    for (let i = 0; i < 3; i++) {
      await me.mutation(api.api.gifts.openNext, { localMidnight })
    }
    const someoneElse = await visitor(t)
    const opened = await someoneElse.mutation(api.api.gifts.openNext, {
      localMidnight,
    })
    expect(opened.giftsLeft).toBe(2)
  })
})

describe('submit_session', () => {
  it('allows 3 notes a day, and notes that can’t be sent don’t count', async () => {
    const t = setup()
    const me = await visitor(t)
    const empty = await me.mutation(api.api.gifts.writeNote, {
      localMidnight,
      text: '  ',
    })
    expect(empty).toEqual({ ok: false, reason: 'empty', notesLeft: 3 })
    for (let i = 0; i < 3; i++) {
      await me.mutation(api.api.gifts.writeNote, {
        localMidnight,
        text: `Hi ${i}`,
      })
    }
    await expect(
      me.mutation(api.api.gifts.writeNote, { localMidnight, text: 'One more' }),
    ).rejects.toMatchObject(limited('submit_session'))
    const notes = await t.run((ctx) => ctx.db.query('notes').collect())
    expect(notes).toHaveLength(3)
  })
})

describe('submit_global', () => {
  it('stops spam from many sessions, and undoes the session’s count', async () => {
    const t = setup()
    let sent = 0
    let error: unknown
    while (!error) {
      const spammer = await visitor(t)
      for (let i = 0; i < 3 && !error; i++) {
        try {
          await spammer.mutation(api.api.gifts.writeNote, {
            localMidnight,
            text: `Spam ${sent}`,
          })
          sent++
        } catch (e) {
          error = e
          const today = await spammer.query(api.api.gifts.today, {
            localMidnight,
          })
          expect(today.notesLeft).toBe(3 - i)
        }
      }
    }
    expect(error).toMatchObject(limited('submit_global'))
    expect(sent).toBe(60)

    vi.advanceTimersByTime(HOUR)
    const later = await visitor(t)
    const ok = await later.mutation(api.api.gifts.writeNote, {
      localMidnight,
      text: 'Later',
    })
    expect(ok.ok).toBe(true)
  })
})

describe('session_create', () => {
  it('stops farming sessions', async () => {
    const t = setup()
    for (let i = 0; i < 300; i++) await visitor(t)
    await expect(visitor(t)).rejects.toMatchObject(limited('session_create'))
    const users = await t.run((ctx) => ctx.db.query('users').collect())
    expect(users).toHaveLength(300)
  })

  it('allows 50 new sessions a day from one IP address', async () => {
    const t = setup()
    const start = (ip: string) =>
      t.mutation(api.auth.signInAnonymously, { key: KEY, ip })
    for (let i = 0; i < 50; i++) await start('203.0.113.7')
    await expect(start('203.0.113.7')).rejects.toMatchObject(
      limited('session_create_ip'),
    )
    await expect(start('198.51.100.4')).resolves.toBeDefined()
    vi.advanceTimersByTime(DAY)
    await expect(start('203.0.113.7')).resolves.toBeDefined()
  })

  it('isn’t used up by calls without the Worker’s key', async () => {
    const t = setup()
    for (let i = 0; i < 400; i++) {
      await t
        .mutation(api.auth.signInAnonymously, { key: 'guess' })
        .catch(() => undefined)
    }
    await expect(visitor(t)).resolves.toBeDefined()
  })
})

describe('buckets for what comes later', () => {
  const trips = async (
    name: 'ai_check_global' | 'ai_check_global_daily' | 'report_session',
    allowed: number,
    key?: string,
  ) => {
    const t = setup()
    await t.run(async (ctx) => {
      for (let i = 0; i < allowed; i++) {
        const status = await rateLimiter.limit(ctx, name, { key })
        expect(status.ok).toBe(true)
      }
      await expect(
        rateLimiter.limit(ctx, name, { key, throws: true }),
      ).rejects.toMatchObject(limited(name))
      if (key) {
        const other = await rateLimiter.limit(ctx, name, { key: 'other' })
        expect(other.ok).toBe(true)
      }
    })
  }

  it('ai_check_global allows 200 an hour', () => trips('ai_check_global', 200))

  it('ai_check_global_daily allows 2,000 a day', () =>
    trips('ai_check_global_daily', 2000))

  it('report_session allows 5 a day per session', () =>
    trips('report_session', 5, 'a-visitor'))
})
