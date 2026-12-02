// The AI check end to end on a local Convex backend (convex-test), with the
// Convex AI Gateway out of reach, as it is in tests.
import { convexTest } from 'convex-test'
import authTest from '@convex-dev/auth/test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import workpoolTest from '@convex-dev/workpool/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { api, internal } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import schema from '../../convex/schema'

const modules = import.meta.glob('../../convex/**/*.ts')

const KEY = 'worker-key'

const setup = () => {
  const t = convexTest(schema, modules)
  authTest.registerCore(t)
  rateLimiterTest.register(t)
  workpoolTest.register(t, 'noteCheckPool')
  return t
}

type Backend = ReturnType<typeof setup>
type Session = ReturnType<Backend['withIdentity']>

const sessions = new WeakMap<Backend, Map<string, Session>>()

/** `name`'s session on this backend, started the first time it's needed. */
const as = async (t: Backend, name: string) => {
  let named = sessions.get(t)
  if (!named) sessions.set(t, (named = new Map()))
  let session = named.get(name)
  if (!session) {
    const { tokens } = await t.mutation(api.auth.signInAnonymously, {
      key: KEY,
    })
    session = t.withIdentity(authTest.sessionIdentity(tokens))
    named.set(name, session)
  }
  return session
}

/** The writer's view of where their note is. */
const checkOf = async (t: Backend, noteId: Id<'notes'>, name = 'writer') =>
  (await as(t, name)).query(api.noteCheck.status, { noteId })

const write = async (t: Backend, text: string) => {
  const sent = await (
    await as(t, 'writer')
  ).mutation(api.gifts.writeNote, { localMidnight: 0, text })
  if (!sent.ok || sent.status !== 'pending') throw new Error('Not pending')
  return sent.noteId
}

const statusOf = (t: Backend, noteId: Id<'notes'>) =>
  t.run(async (ctx) => (await ctx.db.get(noteId))?.status)

const finish = (t: Backend, noteId: Id<'notes'>, result: object) =>
  t.mutation(internal.noteCheck.checked, {
    workId: 'work',
    context: { noteId },
    result,
  } as never)

/**
 * Stands in for the Convex AI Gateway. `chat` is Haiku's reply or an HTTP
 * error status, `decisions` Jev's answers or an HTTP error status. Counts
 * the calls, and keeps the `state` Jev was sent.
 */
const gateway = (reply: {
  chat: string | number
  decisions: { genuine: number; kind: number } | number
}) => {
  const calls = { chats: 0, decisions: 0, state: undefined as unknown }
  vi.stubGlobal('fetch', (url: string, init: { body: string }) => {
    if (url.endsWith('/v1/chat/completions')) {
      calls.chats++
      return Promise.resolve(
        typeof reply.chat === 'number'
          ? new Response('', { status: reply.chat })
          : Response.json({
              choices: [{ message: { content: reply.chat } }],
            }),
      )
    }
    calls.decisions++
    calls.state = (JSON.parse(init.body) as { state: unknown }).state
    const { decisions } = reply
    return Promise.resolve(
      typeof decisions === 'number'
        ? new Response('', { status: decisions })
        : Response.json({
            answers: {
              genuine: { type: 'noul', noul: decisions.genuine },
              kind: { type: 'noul', noul: decisions.kind },
            },
          }),
    )
  })
  return calls
}

/**
 * Every note new readers are first dealt, over 150 readers. A dealable note
 * among the 12 sayings is missed with a chance of about one in a million.
 */
const dealt = async (t: Backend) => {
  const texts = new Set<string>()
  for (let i = 0; i < 150; i++) {
    const opened = await (
      await as(t, `reader-${i}`)
    ).mutation(api.gifts.openNext, { localMidnight: 0 })
    texts.add(opened.text)
  }
  return texts
}

describe('the AI check', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubEnv('CONVEX_CLOUD_URL', 'https://test.convex.cloud')
    vi.stubEnv('SESSION_MINT_KEY', KEY)
    vi.stubEnv('IP_HASH_SALT', 'salt')
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('saves a new note as pending, cleaned, and never deals it', async () => {
    const t = setup()
    const noteId = await write(t, ' You\u200b’re doing great.\u202e ')
    expect(await t.run((ctx) => ctx.db.get(noteId))).toMatchObject({
      text: 'You’re doing great.',
      status: 'pending',
    })
    expect(await dealt(t)).not.toContain('You’re doing great.')
    expect(await checkOf(t, noteId)).toEqual({
      status: 'pending',
    })
  })

  it('deals a note once it is approved', async () => {
    const t = setup()
    const noteId = await write(t, 'You’re doing great.')
    await finish(t, noteId, {
      kind: 'success',
      returnValue: { status: 'approved', reasons: [] },
    })
    expect(await statusOf(t, noteId)).toBe('approved')
    expect(await dealt(t)).toContain('You’re doing great.')
  })

  it('tells the writer why a note was rejected, and never deals it', async () => {
    const t = setup()
    const noteId = await write(t, 'You’re ugly.')
    await finish(t, noteId, {
      kind: 'success',
      returnValue: { status: 'rejected', reasons: ['mean'] },
    })
    expect(await checkOf(t, noteId)).toEqual({
      status: 'rejected',
      reasons: ['mean'],
    })
    expect(await dealt(t)).not.toContain('You’re ugly.')
  })

  it('leaves a note for review when the gateway keeps failing', async () => {
    const t = setup()
    const haiku = gateway({ chat: 502, decisions: { genuine: 1, kind: 1 } })
    const noteId = await write(t, 'You’re doing great.')
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(haiku.chats).toBe(4)
    expect(await statusOf(t, noteId)).toBe('needs_review')
    expect(await dealt(t)).not.toContain('You’re doing great.')
  })

  it('approves a note when Haiku and Jev both approve it', async () => {
    const t = setup()
    const calls = gateway({
      chat: '{"verdict":"approved","reasons":[]}',
      decisions: { genuine: 0.97, kind: 0.93 },
    })
    const noteId = await write(t, 'You’re doing great.')
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(calls).toMatchObject({ chats: 1, decisions: 1 })
    expect(calls.state).toEqual({ note: 'You’re doing great.' })
    expect(await statusOf(t, noteId)).toBe('approved')
  })

  it('sends a note to review when Jev disagrees', async () => {
    const t = setup()
    gateway({
      chat: '{"verdict":"approved","reasons":[]}',
      decisions: { genuine: 0.97, kind: 0.2 },
    })
    const noteId = await write(t, 'Even someone like you deserves a gift.')
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await statusOf(t, noteId)).toBe('needs_review')
  })

  it('never approves without Jev, but keeps Haiku’s rejections', async () => {
    const t = setup()
    gateway({ chat: '{"verdict":"approved","reasons":[]}', decisions: 502 })
    const kind = await write(t, 'You’re doing great.')
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await statusOf(t, kind)).toBe('needs_review')

    gateway({
      chat: '{"verdict":"rejected","reasons":["mean"]}',
      decisions: 502,
    })
    const unkind = await write(t, 'You’re ugly.')
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await statusOf(t, unkind)).toBe('rejected')
  })

  it('takes distress from Haiku even when Jev calls the note kind', async () => {
    const t = setup()
    gateway({
      chat: '{"verdict":"distress","reasons":[]}',
      decisions: { genuine: 0.99, kind: 0.99 },
    })
    const noteId = await write(t, 'Not sure I’ll be here next Christmas.')
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await statusOf(t, noteId)).toBe('distress')
  })

  it('never approves a note after its check failed', async () => {
    const t = setup()
    const noteId = await write(t, 'You’re doing great.')
    await finish(t, noteId, { kind: 'failed', error: 'HTTP 502' })
    await finish(t, noteId, {
      kind: 'success',
      returnValue: { status: 'approved', reasons: [] },
    })
    expect(await statusOf(t, noteId)).toBe('needs_review')
  })

  it('answers a distressed writer with care, and forgets their words', async () => {
    const t = setup()
    const noteId = await write(t, 'Not sure I’ll be here next Christmas.')
    await finish(t, noteId, {
      kind: 'success',
      returnValue: { status: 'distress', reasons: [] },
    })
    expect(await t.run((ctx) => ctx.db.get(noteId))).toMatchObject({
      text: '',
      status: 'distress',
    })
    const status = await checkOf(t, noteId)
    expect(status).toEqual({
      status: 'distress',
      comfort: expect.stringMatching(/\S/),
    })
  })

  it('answers clear distress at once, without saving or counting it', async () => {
    const t = setup()
    const sent = await (
      await as(t, 'writer')
    ).mutation(api.gifts.writeNote, {
      localMidnight: 0,
      text: 'I want to die.',
    })
    expect(sent).toEqual({
      ok: true,
      status: 'distress',
      comfort: expect.stringMatching(/\S/),
      notesLeft: 3,
    })
    expect(await t.run((ctx) => ctx.db.query('notes').collect())).toEqual([])
  })

  it('shows a note’s check only to its writer', async () => {
    const t = setup()
    const noteId = await write(t, 'You’re doing great.')
    await expect(checkOf(t, noteId, 'reader')).rejects.toThrow(
      'That note is gone',
    )
  })

  it('keeps a note out of the random order until it is approved', async () => {
    const t = setup()
    gateway({
      chat: '{"status":"approved","reasons":[]}',
      decisions: { genuine: 0.9, kind: 0.9 },
    })
    const noteId = await write(t, 'You are doing great.')
    const randOf = () => t.run(async (ctx) => (await ctx.db.get(noteId))?.rand)
    expect(await randOf()).toBe(-1)
    await finish(t, noteId, {
      kind: 'success',
      returnValue: { status: 'approved', reasons: [] },
    })
    const rand = await randOf()
    expect(rand).toBeGreaterThanOrEqual(0)
    expect(rand).toBeLessThan(1)
  })

  it('queues notes from before checks', async () => {
    const t = setup()
    const noteId = await t.run((ctx) =>
      ctx.db.insert('notes', { text: 'Old note', visitorId: 'old', score: 0 }),
    )
    expect(await dealt(t)).not.toContain('Old note')
    expect(await t.mutation(internal.noteCheck.checkOlderNotes, {})).toBe(1)
    expect(await statusOf(t, noteId)).toBe('pending')
    expect(await t.mutation(internal.noteCheck.checkOlderNotes, {})).toBe(0)
  })
})
