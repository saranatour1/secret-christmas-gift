import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vite-plus/test'

import { api } from '../../convex/_generated/api'
import { PULL_AT_REPORTS } from '../../convex/moderation'
import schema from '../../convex/schema'

const modules = import.meta.glob('../../convex/**/*.ts')

type NoteFields = {
  visitorId?: string
  status?: 'approved' | 'rejected' | 'pending' | 'needs_review' | 'distress'
  score?: number
  reports?: number
}

async function noteWith(fields: NoteFields) {
  const t = convexTest(schema, modules)
  const noteId = await t.run((ctx) =>
    ctx.db.insert('notes', { text: 'You are doing great.', ...fields }),
  )
  return { t, noteId }
}

describe('a shared note', () => {
  it('shows an approved note someone voted up, to anyone', async () => {
    const { t, noteId } = await noteWith({
      visitorId: 'writer',
      status: 'approved',
      score: 2,
    })
    expect(await t.query(api.gifts.shared, { noteId })).toEqual({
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
    const { t, noteId } = await noteWith(fields)
    expect(await t.query(api.gifts.shared, { noteId })).toBeNull()
  })

  it('shows nothing for an ID that isn’t a note', async () => {
    const { t } = await noteWith({ score: 1 })
    for (const noteId of ['', 'nonsense', 'k57abc']) {
      expect(await t.query(api.gifts.shared, { noteId })).toBeNull()
    }
  })
})
