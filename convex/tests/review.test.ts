// A person's say on the AI check, through the review functions reviewers run
// from the Convex dashboard (model/review.ts), against convex-test.
import { convexTest } from 'convex-test'
import authTest from '@convex-dev/auth/test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import workpoolTest from '@convex-dev/workpool/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { api, internal } from '../_generated/api'
import type { Id } from '../_generated/dataModel'
import schema from '../schema'
import type { Verdict } from '../lib/verdict'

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
type Session = Awaited<ReturnType<typeof session>>

async function session(t: Backend) {
  const { tokens } = await t.mutation(api.auth.signInAnonymously, { key: KEY })
  return t.withIdentity(authTest.sessionIdentity(tokens))
}

/** Writes a note, and has the AI check end with `verdict`. */
async function written(t: Backend, text: string, verdict: Verdict) {
  const writer = await session(t)
  const sent = await writer.mutation(api.api.gifts.writeNote, {
    localMidnight: 0,
    text,
  })
  if (!sent.ok || sent.status !== 'pending') throw new Error('Not pending')
  await t.mutation(internal.model.noteCheck.checked, {
    workId: 'work',
    context: { noteId: sent.noteId },
    result: { kind: 'success', returnValue: verdict },
  } as never)
  return { noteId: sent.noteId, writer }
}

const readers = new WeakMap<Backend, Array<Session>>()

/**
 * Every note 150 readers are dealt next, the same readers each time. A note
 * among the 12 sayings is missed with a chance of about one in 100,000.
 */
async function dealt(t: Backend) {
  let all = readers.get(t)
  if (!all) {
    all = []
    for (let i = 0; i < 150; i++) all.push(await session(t))
    readers.set(t, all)
  }
  const texts = new Set<string>()
  for (const reader of all) {
    const opened = await reader.mutation(api.api.gifts.openNext, {
      localMidnight: 0,
    })
    texts.add(opened.text)
  }
  return texts
}

const ids = (notes: Array<{ noteId: Id<'notes'> }>) =>
  notes.map((n) => n.noteId)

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

describe('the review queue', () => {
  it('holds notes the AI was unsure about until a person approves them', async () => {
    const t = setup()
    const { noteId, writer } = await written(t, 'You did your best today.', {
      status: 'needs_review',
      reasons: [],
    })
    const queue = await t.query(internal.model.review.queue, {})
    expect(ids(queue.unsure)).toEqual([noteId])
    expect(await dealt(t)).not.toContain('You did your best today.')

    await t.mutation(internal.model.review.approve, { noteId })
    expect(
      ids((await t.query(internal.model.review.queue, {})).unsure),
    ).toEqual([])
    expect(await dealt(t)).toContain('You did your best today.')
    expect(await writer.query(api.api.noteCheck.status, { noteId })).toEqual({
      status: 'approved',
    })
  })

  it('lets a person overturn a rejection', async () => {
    const t = setup()
    const { noteId } = await written(t, 'Go hug your dog, he misses you.', {
      status: 'rejected',
      reasons: ['personal_details'],
    })
    expect(
      ids((await t.query(internal.model.review.queue, {})).rejected),
    ).toEqual([noteId])
    await t.mutation(internal.model.review.approve, { noteId })
    expect(await dealt(t)).toContain('Go hug your dog, he misses you.')
  })

  it('drops a rejection a person agreed with from the queue', async () => {
    const t = setup()
    const { noteId, writer } = await written(t, 'Shop our sale today', {
      status: 'rejected',
      reasons: ['ad'],
    })
    await t.mutation(internal.model.review.reject, { noteId })
    const queue = await t.query(internal.model.review.queue, {})
    expect(queue.rejected).toEqual([])
    expect(await writer.query(api.api.noteCheck.status, { noteId })).toEqual({
      status: 'rejected',
      reasons: ['ad'],
    })
  })

  it('lets a person take down a note the AI approved', async () => {
    const t = setup()
    const { noteId } = await written(t, 'You are lovely.', {
      status: 'approved',
      reasons: [],
    })
    expect(await dealt(t)).toContain('You are lovely.')
    await t.mutation(internal.model.review.reject, {
      noteId,
      reasons: ['mean'],
    })
    expect(await dealt(t)).not.toContain('You are lovely.')
  })

  it('works when the status is changed in the dashboard’s data view', async () => {
    const t = setup()
    const { noteId } = await written(t, 'Tea, blanket, nap. You earned it.', {
      status: 'needs_review',
      reasons: [],
    })
    await t.run((ctx) => ctx.db.patch(noteId, { status: 'approved' }))
    expect(await dealt(t)).toContain('Tea, blanket, nap. You earned it.')
  })

  it('can’t decide on a note whose writer was in distress', async () => {
    const t = setup()
    const { noteId } = await written(t, 'Not sure I’ll be here next year.', {
      status: 'distress',
      reasons: [],
    })
    await expect(
      t.mutation(internal.model.review.approve, { noteId }),
    ).rejects.toThrow('their words weren’t kept')
  })
})
