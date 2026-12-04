// The kind notes in lib/kindNotes.ts, held to the rules a visitor's note
// meets, and model/seed.ts `testRunInternal` adding them, against
// convex-test.
import { convexTest } from 'convex-test'
import authTest from '@convex-dev/auth/test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import workpoolTest from '@convex-dev/workpool/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { api, internal } from '../_generated/api'
import { NOTE_MAX_LENGTH } from '../lib/daily'
import { signalsDistress } from '../lib/distress'
import { kindNotes } from '../lib/kindNotes'
import { messages } from '../lib/messages'
import {
  HIDE_AT_SCORE,
  PULL_AT_REPORTS,
  dealableFor,
  hasLink,
} from '../lib/moderation'
import { clean, looksLikeInjection } from '../lib/verdict'
import { TEST_WRITER } from '../model/seed'
import schema from '../schema'

const modules = import.meta.glob('../**/*.ts')
const KEY = 'worker-key'

function setup() {
  const t = convexTest(schema, modules)
  authTest.registerCore(t)
  rateLimiterTest.register(t)
  workpoolTest.register(t, 'noteCheckPool')
  return t
}

type Backend = ReturnType<typeof setup>

const testRun = (t: Backend) =>
  t.mutation(internal.model.seed.testRunInternal, {})

const testNotes = (t: Backend) =>
  t.run((ctx) =>
    ctx.db
      .query('notes')
      .withIndex('by_writer', (q) => q.eq('visitorId', TEST_WRITER))
      .collect(),
  )

beforeEach(() => {
  vi.stubEnv('CONVEX_CLOUD_URL', 'https://test.convex.cloud')
  vi.stubEnv('SESSION_MINT_KEY', KEY)
  vi.stubEnv('IP_HASH_SALT', 'salt')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('the kind notes', () => {
  it('are in English and Arabic', () => {
    expect(kindNotes.some((n) => /[a-z]/i.test(n))).toBe(true)
    expect(kindNotes.some((n) => /\p{Script=Arabic}/u.test(n))).toBe(true)
  })

  it.each(kindNotes)('passes what writeNote checks: %s', (note) => {
    expect(clean(note).trim()).toBe(note)
    expect(note.length).toBeGreaterThan(0)
    expect(note.length).toBeLessThanOrEqual(NOTE_MAX_LENGTH)
    expect(hasLink(note)).toBe(false)
    expect(signalsDistress(note)).toBe(false)
    expect(looksLikeInjection(note)).toBe(false)
  })

  it('has no repeats, and none of the sayings', () => {
    expect(new Set(kindNotes).size).toBe(kindNotes.length)
    expect(kindNotes.filter((n) => messages.includes(n))).toEqual([])
  })
})

describe('testRunInternal', () => {
  it('adds every kind note as an approved note from the test writer', async () => {
    const t = setup()
    expect(await testRun(t)).toEqual({ added: kindNotes.length, skipped: 0 })

    const notes = await testNotes(t)
    expect(notes.map((n) => n.text).sort()).toEqual([...kindNotes].sort())
    for (const note of notes) {
      expect(note).toMatchObject({
        status: 'approved',
        reasons: [],
        views: 0,
        score: 0,
      })
      expect(note.rand).toBeGreaterThanOrEqual(0)
      expect(note.reviewedAt).toBeTypeOf('number')
    }
    expect(new Set(notes.map((n) => n.slug)).size).toBe(notes.length)
  })

  it('adds nothing when it runs again', async () => {
    const t = setup()
    await testRun(t)
    expect(await testRun(t)).toEqual({ added: 0, skipped: kindNotes.length })
    expect(await testNotes(t)).toHaveLength(kindNotes.length)
  })

  it('doesn’t bring back a note a person rejected', async () => {
    const t = setup()
    await testRun(t)
    const [note] = await testNotes(t)
    await t.mutation(internal.model.review.reject, { noteId: note._id })

    expect(await testRun(t)).toEqual({ added: 0, skipped: kindNotes.length })
    expect((await t.run((ctx) => ctx.db.get(note._id)))?.status).toBe(
      'rejected',
    )
  })

  it('gives them out to visitors right away', async () => {
    const t = setup()
    await testRun(t)
    // 10 visitors open a gift each. With the 12 sayings in the pool too, none
    // of them getting a kind note has a chance of about one in 10^8.
    const opened = new Set<string>()
    for (let i = 0; i < 10; i++) {
      const { tokens } = await t.mutation(api.auth.signInAnonymously, {
        key: KEY,
      })
      const visitor = t.withIdentity(authTest.sessionIdentity(tokens))
      const gift = await visitor.mutation(api.api.gifts.openNext, {
        localMidnight: 0,
      })
      opened.add(gift.text)
    }
    expect(kindNotes.some((n) => opened.has(n))).toBe(true)
  })

  it('leaves them to votes and reports, unlike the sayings', async () => {
    const t = setup()
    await testRun(t)
    const [votedDown, reported, kept] = await testNotes(t)
    await t.run(async (ctx) => {
      await ctx.db.patch(votedDown._id, { score: HIDE_AT_SCORE })
      await ctx.db.patch(reported._id, { reports: PULL_AT_REPORTS })
    })

    const dealable = dealableFor(await testNotes(t), 'a-visitor').map(
      (n) => n._id,
    )
    expect(dealable).toContain(kept._id)
    expect(dealable).not.toContain(votedDown._id)
    expect(dealable).not.toContain(reported._id)
  })
})
