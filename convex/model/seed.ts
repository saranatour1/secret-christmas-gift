// Notes for trying the app out. `testRunInternal` adds the kind notes in
// lib/kindNotes.ts as notes from a test writer that a person has approved,
// so opening a gift can give them out right away, before visitors have
// written any. They aren't exempt like the sayings: readers can vote them
// down or report them, and a person can reject them (see review.ts).
//
// Run it from the dashboard's Functions page, or with
// `npx convex run model/seed:testRunInternal`. Running it again adds only the
// kind notes it hasn't added before, so a note a person rejected stays
// rejected.
import { v } from 'convex/values'

import { internalMutation } from '../_generated/server'
import { kindNotes } from '../lib/kindNotes'
import { newSlug } from '../lib/slugs'

/**
 * The test writer's visitor ID. No session ever has it (visitor IDs are
 * Convex IDs, which have no hyphens), so every visitor can be given these.
 */
export const TEST_WRITER = 'test-run'

export const testRunInternal = internalMutation({
  args: {},
  returns: v.object({ added: v.number(), skipped: v.number() }),
  handler: async (ctx) => {
    const written = await ctx.db
      .query('notes')
      .withIndex('by_writer', (q) => q.eq('visitorId', TEST_WRITER))
      .collect()
    const have = new Set(written.map((note) => note.text))
    let added = 0
    for (const text of kindNotes) {
      if (have.has(text)) continue
      await ctx.db.insert('notes', {
        text,
        visitorId: TEST_WRITER,
        status: 'approved',
        reasons: [],
        reviewedAt: Date.now(),
        views: 0,
        score: 0,
        rand: Math.random(),
        slug: await newSlug(ctx),
      })
      have.add(text)
      added++
    }
    return { added, skipped: kindNotes.length - added }
  },
})
