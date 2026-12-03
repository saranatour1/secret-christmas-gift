// Anonymous sessions, against the real Convex functions in convex-test.
import { convexTest } from 'convex-test'
import authTest from '@convex-dev/auth/test'
import { decodeAccessToken } from '@convex-dev/auth/ssr'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { api } from '../../convex/_generated/api'
import schema from '../../convex/schema'
import {
  ACCESS_TOKEN_TTL,
  SESSION_IDLE_TIMEOUT,
  SESSION_MAX_LIFETIME,
} from '../../convex/sessions'

const modules = import.meta.glob('../../convex/**/*.ts')
const KEY = 'worker-key'
const localMidnight = () => new Date().setHours(0, 0, 0, 0)

function setup() {
  const t = convexTest(schema, modules)
  authTest.registerCore(t)
  rateLimiterTest.register(t)
  return t
}

type T = ReturnType<typeof setup>

async function start(
  t: T,
  args: { ip?: string; legacyVisitorId?: string } = {},
) {
  const { tokens } = await t.mutation(api.auth.signInAnonymously, {
    key: KEY,
    ...args,
  })
  return { tokens, as: t.withIdentity(authTest.sessionIdentity(tokens)) }
}

const noSession = { data: { kind: 'NoSession' } }

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv('CONVEX_CLOUD_URL', 'https://test.convex.cloud')
  vi.stubEnv('SESSION_MINT_KEY', KEY)
  vi.stubEnv('IP_HASH_SALT', 'salt')
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('starting a session', () => {
  it('gives each new session its own visitor', async () => {
    const t = setup()
    const one = await start(t)
    const two = await start(t)
    expect(one.tokens.userId).not.toBe(two.tokens.userId)
    const today = await one.as.query(api.gifts.today, {
      localMidnight: localMidnight(),
    })
    expect(today.giftsLeft).toBe(3)
  })

  it('keeps neither the IP address nor its hash with the visitor', async () => {
    const t = setup()
    const { tokens } = await start(t, { ip: '203.0.113.7' })
    const user = await t.run((ctx) => ctx.db.get(tokens.userId as never))
    expect(Object.keys(user as object).sort()).toEqual([
      '_creationTime',
      '_id',
      'visitorId',
    ])
  })

  it('hands out access tokens that last an hour', async () => {
    const t = setup()
    const { tokens } = await start(t)
    const { exp } = decodeAccessToken(tokens.accessToken)
    expect(exp! * 1000 - Date.now()).toBeCloseTo(ACCESS_TOKEN_TTL * 1000, -4)
  })

  it('is refused without the Worker’s key', async () => {
    const t = setup()
    await expect(
      t.mutation(api.auth.signInAnonymously, { key: 'guess' }),
    ).rejects.toMatchObject({ data: { kind: 'Forbidden' } })
  })

  it.each([
    [['SESSION_MINT_KEY']],
    [['IP_HASH_SALT']],
    [['SESSION_MINT_KEY', 'IP_HASH_SALT']],
  ])(
    'is refused while the deployment has no %j, naming it',
    async (missing) => {
      const t = setup()
      for (const name of missing) vi.stubEnv(name, '')
      await expect(
        t.mutation(api.auth.signInAnonymously, { key: KEY }),
      ).rejects.toMatchObject({ data: { kind: 'NotConfigured', missing } })
    },
  )
})

describe('who is asking', () => {
  it('comes from the session, never from an argument', async () => {
    const t = setup()
    const args = { localMidnight: localMidnight() }
    await expect(t.query(api.gifts.today, args)).rejects.toMatchObject(
      noSession,
    )
    await expect(t.mutation(api.gifts.openNext, args)).rejects.toMatchObject(
      noSession,
    )
    await expect(
      t.mutation(api.gifts.writeNote, { ...args, text: 'Hello' }),
    ).rejects.toMatchObject(noSession)
    const { as } = await start(t)
    await expect(
      as.mutation(api.gifts.openNext, {
        ...args,
        visitorId: 'someone-else',
      } as never),
    ).rejects.toThrow(/visitorId/)
  })

  it('can’t be forged with a made-up session', async () => {
    const t = setup()
    const { tokens } = await start(t)
    const args = { localMidnight: localMidnight() }
    for (const subject of [tokens.userId, 'k57abc', 'anything']) {
      await expect(
        t.withIdentity({ subject }).query(api.gifts.today, args),
      ).rejects.toMatchObject(noSession)
    }
  })

  it('refuses a session that has expired', async () => {
    const t = setup()
    const { tokens, as } = await start(t)
    const args = { localMidnight: localMidnight() }
    vi.advanceTimersByTime(SESSION_IDLE_TIMEOUT * 1000 + 1)
    await expect(as.query(api.gifts.today, args)).rejects.toMatchObject(
      noSession,
    )
    const refreshed = await t.mutation(api.auth.refreshSession, {
      refreshToken: tokens.refreshToken,
    })
    expect(refreshed.kind).toBe('noSession')
  })

  it('refuses a session past its lifetime, however often refreshed', async () => {
    const t = setup()
    let { tokens, as } = await start(t)
    const args = { localMidnight: localMidnight() }
    const day = 24 * 60 * 60 * 1000
    for (let days = 0; days < SESSION_MAX_LIFETIME / (24 * 60 * 60); days++) {
      vi.advanceTimersByTime(day)
      const refreshed = await t.mutation(api.auth.refreshSession, {
        refreshToken: tokens.refreshToken,
      })
      if (refreshed.kind !== 'rotated') break
      tokens = refreshed.tokens
      as = t.withIdentity(authTest.sessionIdentity(tokens))
    }
    vi.advanceTimersByTime(day)
    await expect(as.query(api.gifts.today, args)).rejects.toMatchObject(
      noSession,
    )
    const refreshed = await t.mutation(api.auth.refreshSession, {
      refreshToken: tokens.refreshToken,
    })
    expect(refreshed.kind).toBe('noSession')
  })

  it('refuses a session that was signed out', async () => {
    const t = setup()
    const { tokens, as } = await start(t)
    await t.mutation(api.auth.signOut, { refreshToken: tokens.refreshToken })
    await expect(
      as.query(api.gifts.today, { localMidnight: localMidnight() }),
    ).rejects.toMatchObject(noSession)
  })

  it('keeps a visitor through refreshes', async () => {
    const t = setup()
    const { tokens, as } = await start(t)
    const args = { localMidnight: localMidnight() }
    await as.mutation(api.gifts.openNext, args)
    vi.advanceTimersByTime(60 * 60 * 1000)
    const refreshed = await t.mutation(api.auth.refreshSession, {
      refreshToken: tokens.refreshToken,
    })
    if (refreshed.kind !== 'rotated') throw new Error('not refreshed')
    const again = t.withIdentity(authTest.sessionIdentity(refreshed.tokens))
    expect((await again.query(api.gifts.today, args)).giftsLeft).toBe(2)
  })
})

describe('visitors who share a network', () => {
  it('are each their own visitor, with their own day', async () => {
    const t = setup()
    const one = await start(t, { ip: '203.0.113.7' })
    const two = await start(t, { ip: '203.0.113.7' })
    expect(two.tokens.userId).not.toBe(one.tokens.userId)
    const args = { localMidnight: localMidnight() }
    await one.as.mutation(api.gifts.openNext, args)
    expect((await one.as.query(api.gifts.today, args)).giftsLeft).toBe(2)
    expect((await two.as.query(api.gifts.today, args)).giftsLeft).toBe(3)
  })

  it('can be dealt each other’s notes', async () => {
    const t = setup()
    const writer = await start(t, { ip: '203.0.113.7' })
    const reader = await start(t, { ip: '203.0.113.7' })
    // One saying, which the reader has just had, so the note from their
    // neighbor is the only one left to deal.
    await t.run(async (ctx) => {
      const saying = await ctx.db.insert('notes', {
        text: 'A saying',
        score: 0,
        rand: 0.25,
      })
      await ctx.db.insert('notes', {
        text: 'From a desk nearby',
        visitorId: writer.tokens.userId,
        status: 'approved',
        score: 0,
        rand: 0.5,
      })
      await ctx.db.insert('decks', {
        visitorId: reader.tokens.userId,
        recent: [saying],
      })
    })
    const opened = await reader.as.mutation(api.gifts.openNext, {
      localMidnight: localMidnight(),
    })
    expect(opened.text).toBe('From a desk nearby')
  })

  it('each get only their own deck from before sessions', async () => {
    const t = setup()
    await t.run((ctx) =>
      ctx.db.insert('decks', { visitorId: 'old-browser-id', upcoming: [] }),
    )
    const { tokens } = await start(t, {
      ip: '203.0.113.7',
      legacyVisitorId: 'old-browser-id',
    })
    const user = await t.run((ctx) => ctx.db.get(tokens.userId as never))
    expect(user).toMatchObject({ visitorId: 'old-browser-id' })
    const neighbor = await start(t, { ip: '203.0.113.7' })
    expect(neighbor.tokens.userId).not.toBe(tokens.userId)
  })
})

describe('visitors from before sessions', () => {
  async function legacyVisitor(t: T) {
    return t.run(async (ctx) => {
      const mine = await ctx.db.insert('notes', {
        text: 'From before',
        visitorId: 'old-browser-id',
      })
      const theirs = await ctx.db.insert('notes', {
        text: 'A saying',
        score: 1,
      })
      await ctx.db.insert('decks', {
        visitorId: 'old-browser-id',
        upcoming: [],
        seen: [{ note: theirs }],
        votes: { [theirs]: 1 },
      })
      return { mine, theirs }
    })
  }

  it('keep their deck, votes and notes', async () => {
    const t = setup()
    const { theirs } = await legacyVisitor(t)
    const { as } = await start(t, { legacyVisitorId: 'old-browser-id' })
    const saved = await as.mutation(api.gifts.vote, {
      noteId: theirs,
      value: 1,
    })
    expect(saved).toEqual({ score: 1, myVote: 1 })
    for (let i = 0; i < 3; i++) {
      const opened = await as.mutation(api.gifts.openNext, {
        localMidnight: localMidnight(),
      })
      expect(opened.text).not.toBe('From before')
    }
  })

  it('can claim an old ID only once, and only one that had a deck', async () => {
    const t = setup()
    await legacyVisitor(t)
    const first = await start(t, { legacyVisitorId: 'old-browser-id' })
    const second = await start(t, { legacyVisitorId: 'old-browser-id' })
    const madeUp = await start(t, { legacyVisitorId: 'never-seen' })
    const visitorIds = await t.run(async (ctx) =>
      Promise.all(
        [first, second, madeUp].map(
          async ({ tokens }) =>
            (
              (await ctx.db.get(tokens.userId as never)) as {
                visitorId: string
              }
            ).visitorId,
        ),
      ),
    )
    expect(visitorIds).toEqual([
      'old-browser-id',
      second.tokens.userId,
      madeUp.tokens.userId,
    ])
  })
})
