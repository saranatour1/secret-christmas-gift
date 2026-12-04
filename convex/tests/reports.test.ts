// Readers reporting notes (model/gifts.ts `report`) and voting them down
// (`vote`), and both reaching the review queue (model/review.ts), against
// convex-test.
import { convexTest } from 'convex-test'
import authTest from '@convex-dev/auth/test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import workpoolTest from '@convex-dev/workpool/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { api, internal } from '../_generated/api'
import type { Id } from '../_generated/dataModel'
import { HIDE_AT_SCORE } from '../lib/moderation'
import schema from '../schema'

const modules = import.meta.glob('../**/*.ts')
const KEY = 'worker-key'
const TEXT = 'You are doing better than you think.'

function setup() {
  const t = convexTest(schema, modules)
  authTest.registerCore(t)
  rateLimiterTest.register(t)
  workpoolTest.register(t, 'noteCheckPool')
  return t
}

type Backend = ReturnType<typeof setup>

async function session(t: Backend) {
  const { tokens } = await t.mutation(api.auth.signInAnonymously, { key: KEY })
  return {
    visitorId: tokens.userId,
    as: t.withIdentity(authTest.sessionIdentity(tokens)),
  }
}

type Session = Awaited<ReturnType<typeof session>>

/** A note someone wrote, approved by the AI check. */
async function approvedNote(t: Backend, text = TEXT) {
  const writer = await session(t)
  const sent = await writer.as.mutation(api.api.gifts.writeNote, {
    localMidnight: 0,
    text,
  })
  if (!sent.ok || sent.status !== 'pending') throw new Error('Not pending')
  await t.mutation(internal.model.noteCheck.checked, {
    workId: 'work',
    context: { noteId: sent.noteId },
    result: {
      kind: 'success',
      returnValue: { status: 'approved', reasons: [] },
    },
  } as never)
  return sent.noteId
}

/** A reader who has just opened `noteId`. */
async function readerOf(t: Backend, noteId: Id<'notes'>) {
  const reader = await session(t)
  await t.run((ctx) =>
    ctx.db.insert('decks', { visitorId: reader.visitorId, recent: [noteId] }),
  )
  return reader
}

function report(
  reader: Session,
  noteId: Id<'notes'>,
  reason: 'mean' | 'personal_details' | 'spam' | 'other' = 'mean',
) {
  return reader.as.mutation(api.api.gifts.report, { noteId, reason })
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
    const opened = await reader.as.mutation(api.api.gifts.openNext, {
      localMidnight: 0,
    })
    texts.add(opened.text)
  }
  return texts
}

const reportedQueue = async (t: Backend) =>
  (await t.query(internal.model.review.queue, {})).reported

const votedQueue = async (t: Backend) =>
  (await t.query(internal.model.review.queue, {})).voted

/** `count` readers who have opened `noteId` each vote it down. */
async function voteDown(t: Backend, noteId: Id<'notes'>, count: number) {
  for (let i = 0; i < count; i++) {
    const reader = await readerOf(t, noteId)
    await reader.as.mutation(api.api.gifts.vote, { noteId, value: -1 })
  }
}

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

describe('reporting a note', () => {
  it('queues it after one report, and pulls it after two', async () => {
    const t = setup()
    const noteId = await approvedNote(t)

    await report(await readerOf(t, noteId), noteId, 'mean')
    expect(await reportedQueue(t)).toEqual([
      expect.objectContaining({
        noteId,
        reports: 1,
        reportReasons: ['mean'],
        pulled: false,
      }),
    ])
    expect(await dealt(t)).toContain(TEXT)

    await report(await readerOf(t, noteId), noteId, 'personal_details')
    expect(await reportedQueue(t)).toEqual([
      expect.objectContaining({
        reports: 2,
        reportReasons: ['mean', 'personal_details'],
        pulled: true,
      }),
    ])
    expect(await dealt(t)).not.toContain(TEXT)
  })

  it('counts one visitor once, and never gives them the note again', async () => {
    const t = setup()
    const noteId = await approvedNote(t)
    const reader = await readerOf(t, noteId)
    await report(reader, noteId)
    await report(reader, noteId, 'spam')
    expect(await reportedQueue(t)).toEqual([
      expect.objectContaining({ reports: 1, reportReasons: ['mean'] }),
    ])
    for (let i = 0; i < 3; i++) {
      const opened = await reader.as.mutation(api.api.gifts.openNext, {
        localMidnight: 0,
      })
      expect(opened.id).not.toBe(noteId)
    }
  })

  it('only takes reports on notes the visitor opened', async () => {
    const t = setup()
    const noteId = await approvedNote(t)
    const stranger = await session(t)
    await expect(report(stranger, noteId)).rejects.toThrow(
      'Only notes you have opened can be reported',
    )
  })

  it('hides a built-in saying from its reporter, without queueing it', async () => {
    const t = setup()
    const reader = await session(t)
    const saying = await reader.as.mutation(api.api.gifts.openNext, {
      localMidnight: 0,
    })
    await report(reader, saying.id)
    expect(await reportedQueue(t)).toEqual([])
    const counted = await t.run(
      async (ctx) => (await ctx.db.get(saying.id))?.reports ?? 0,
    )
    expect(counted).toBe(0)
  })

  it('puts a pulled note back once a person approves it', async () => {
    const t = setup()
    const noteId = await approvedNote(t)
    await report(await readerOf(t, noteId), noteId)
    await report(await readerOf(t, noteId), noteId)
    expect(await dealt(t)).not.toContain(TEXT)

    await t.mutation(internal.model.review.approve, { noteId })
    expect(await reportedQueue(t)).toEqual([])
    expect(await dealt(t)).toContain(TEXT)
  })

  it('takes a reported note down when a person rejects it', async () => {
    const t = setup()
    const noteId = await approvedNote(t)
    await report(await readerOf(t, noteId), noteId)
    await t.mutation(internal.model.review.reject, {
      noteId,
      reasons: ['mean'],
    })
    expect(await reportedQueue(t)).toEqual([])
    expect(await dealt(t)).not.toContain(TEXT)
  })

  it('allows 5 reports a day per visitor', async () => {
    const t = setup()
    const notes: Array<Id<'notes'>> = []
    for (let i = 0; i < 6; i++) notes.push(await approvedNote(t, `Note ${i}`))
    const reader = await session(t)
    await t.run((ctx) =>
      ctx.db.insert('decks', { visitorId: reader.visitorId, recent: notes }),
    )
    for (const noteId of notes.slice(0, 5)) await report(reader, noteId)
    await expect(report(reader, notes[5])).rejects.toMatchObject({
      data: { kind: 'RateLimited', name: 'report_session' },
    })
  })
})

describe('voting a note down', () => {
  it('queues an approved note once its score reaches HIDE_AT_SCORE, lowest first', async () => {
    const t = setup()
    const borderline = await approvedNote(t, 'Borderline')
    const hidden = await approvedNote(t, 'Hidden')
    const lowest = await approvedNote(t, 'Lowest')
    await voteDown(t, borderline, -HIDE_AT_SCORE - 1)
    await voteDown(t, hidden, -HIDE_AT_SCORE)
    await voteDown(t, lowest, -HIDE_AT_SCORE + 1)

    expect(await votedQueue(t)).toEqual([
      expect.objectContaining({
        noteId: lowest,
        text: 'Lowest',
        score: HIDE_AT_SCORE - 1,
      }),
      expect.objectContaining({ noteId: hidden, score: HIDE_AT_SCORE }),
    ])
  })

  it('leaves out the sayings, and notes with no score', async () => {
    const t = setup()
    await t.run(async (ctx) => {
      await ctx.db.insert('notes', { text: 'A saying', score: -10 })
      await ctx.db.insert('notes', {
        text: 'From before scores',
        visitorId: 'old',
        status: 'approved',
      })
    })
    expect(await votedQueue(t)).toEqual([])
  })

  it('keeps an approved note in the queue, and drops a rejected one', async () => {
    const t = setup()
    const noteId = await approvedNote(t)
    await voteDown(t, noteId, -HIDE_AT_SCORE)

    await t.mutation(internal.model.review.approve, { noteId })
    expect((await votedQueue(t)).map((n) => n.noteId)).toEqual([noteId])
    await t.mutation(internal.model.review.reject, {
      noteId,
      reasons: ['mean'],
    })
    expect(await votedQueue(t)).toEqual([])
  })
})
