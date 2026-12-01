import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

/**
 * One card in a deck: an image from the `images` table, a saying, or a note
 * another visitor wrote.
 */
export const deckEntry = v.union(
  v.object({ image: v.id('images') }),
  v.object({ message: v.string() }),
  v.object({ note: v.id('notes') }),
)

export default defineSchema({
  // Pictures in the gift pool, in Convex file storage. The sayings are in
  // code, in messages.ts. Add pictures with scripts/add-gift-images.sh.
  images: defineTable({
    storageId: v.id('_storage'),
    alt: v.string(),
  }),
  // Each visitor's own shuffled deck of every gift. Visitors are anonymous:
  // `visitorId` is a random ID kept in their browser.
  decks: defineTable({
    visitorId: v.string(),
    /** Still to come, in order. */
    upcoming: v.array(deckEntry),
    /** Handed out in this round. */
    seen: v.array(deckEntry),
  }).index('by_visitor', ['visitorId']),
  // Kind notes visitors wrote for someone else. They join everyone's decks
  // right away, except the writer's own. Delete one from the dashboard to
  // take it out.
  notes: defineTable({
    text: v.string(),
    /** The writer, so they never get their own note. */
    visitorId: v.string(),
  }),
})
