import { convexTest } from 'convex-test'
import authTest from '@convex-dev/auth/test'
import rateLimiterTest from '@convex-dev/rate-limiter/test'
import workpoolTest from '@convex-dev/workpool/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { api } from '../../convex/_generated/api'
import { PULL_AT_REPORTS } from '../../convex/moderation'
import schema from '../../convex/schema'

const modules = import.meta.glob('../../convex/**/*.ts')
const SLUG = 'Ab3dEf6hIj9k'
const KEY = 'worker-key'

type NoteFields = {
  visitorId?: string
  status?: 'approved' | 'rejected' | 'pending' | 'needs_review' | 'distress'
  score?: number
  reports?: number
}

async function noteWith(fields: NoteFields) {
  const t = convexTest(schema, modules)
  const noteId = await t.run((ctx) =>
    ctx.db.insert('notes', {
      text: 'You are doing great.',
      slug: SLUG,
      ...fields,
    }),
  )
  return { t, noteId }
}

describe('a shared note', () => {
  it('shows an approved note someone voted up, to anyone', async () => {
    const { t } = await noteWith({
      visitorId: 'writer',
      status: 'approved',
      score: 2,
    })
    expect(await t.query(api.gifts.shared, { slug: SLUG })).toEqual({
      text: 'You are doing great.',
    })
  })

  it.each<[string, NoteFields]>([
    ['not voted up', { visitorId: 'w', status: 'approved', score: 0 }],
    ['voted down', { visitorId: 'w', status: 'approved', score: -2 }],
    ['still being checked', { visitorId: 'w', status: 'pending', score: 3 }],
    ['rejected', { visitorId: 'w', status: 'rejected', score: 3 }],
    [
      'pulled by reports',
      {
        visitorId: 'w',
        status: 'approved',
        score: 3,
        reports: PULL_AT_REPORTS,
      },
    ],
  ])('shows nothing for a note that is %s', async (_, fields) => {
    const { t } = await noteWith(fields)
    expect(await t.query(api.gifts.shared, { slug: SLUG })).toBeNull()
  })

  it('shows nothing for the note’s own ID', async () => {
    const { t, noteId } = await noteWith({ status: 'approved', score: 2 })
    expect(await t.query(api.gifts.shared, { slug: noteId })).toBeNull()
  })

  it('shows nothing for a slug that isn’t a note’s', async () => {
    const { t } = await noteWith({ score: 1 })
    for (const slug of ['', 'nonsense', SLUG.toLowerCase()]) {
      expect(await t.query(api.gifts.shared, { slug })).toBeNull()
    }
  })
})

describe('a note’s slug', () => {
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

  function setup() {
    const t = convexTest(schema, modules)
    authTest.registerCore(t)
    rateLimiterTest.register(t)
    workpoolTest.register(t, 'noteCheckPool')
    return t
  }

  async function visitor(t: ReturnType<typeof setup>) {
    const { tokens } = await t.mutation(api.auth.signInAnonymously, {
      key: KEY,
    })
    return t.withIdentity(authTest.sessionIdentity(tokens))
  }

  it('is random, different for every note, and never its ID', async () => {
    const t = setup()
    const writer = await visitor(t)
    await writer.mutation(api.gifts.openNext, { localMidnight: 0 })
    await writer.mutation(api.gifts.writeNote, {
      localMidnight: 0,
      text: 'You are doing great.',
    })
    const notes = await t.run((ctx) => ctx.db.query('notes').collect())
    expect(notes.length).toBeGreaterThan(1)
    for (const note of notes) {
      expect(note.slug).toMatch(/^[A-Za-z0-9]{12}$/)
      expect(note._id).not.toContain(note.slug)
    }
    expect(new Set(notes.map((n) => n.slug)).size).toBe(notes.length)
  })

  it('is given to a note from before slugs when it’s opened', async () => {
    const t = setup()
    // A saying with no slug, so no new sayings are added.
    const noteId = await t.run((ctx) =>
      ctx.db.insert('notes', { text: 'Rest counts.', rand: 0.5 }),
    )
    const reader = await visitor(t)
    const opened = await reader.mutation(api.gifts.openNext, {
      localMidnight: 0,
    })
    expect(opened.id).toBe(noteId)
    expect(opened.slug).toMatch(/^[A-Za-z0-9]{12}$/)
    const stored = await t.run((ctx) => ctx.db.get(noteId))
    expect(stored?.slug).toBe(opened.slug)
  })
})
