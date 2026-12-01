import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

/**
 * One card in a deck. Decks deal notes; image and message cards are from
 * before notes and are dropped the next time that deck is dealt from.
 */
export const deckEntry = v.union(
  v.object({ note: v.id('notes') }),
  v.object({ image: v.id('images') }),
  v.object({ message: v.string() }),
)

export default defineSchema({
  // Pictures uploaded with scripts/add-gift-images.sh. Gifts are notes now,
  // so these are no longer dealt.
  images: defineTable({
    storageId: v.id('_storage'),
    alt: v.string(),
  }),
  // Kind notes. Nobody sees who wrote one. The sayings in messages.ts are
  // notes too. Delete one from the dashboard to take it out.
  notes: defineTable({
    text: v.string(),
    /** How many times the note has been opened, by anyone. */
    views: v.optional(v.number()),
    /** Upvotes minus downvotes. */
    score: v.optional(v.number()),
    /**
     * The writer's random browser ID, so they never get their own note. It's
     * never shown. The sayings have none.
     */
    visitorId: v.optional(v.string()),
  }),
  // Each visitor's own state: their shuffled deck of notes, today's counts
  // for the daily limits, and their votes. Visitors are anonymous:
  // `visitorId` is a random ID kept in their browser.
  decks: defineTable({
    visitorId: v.string(),
    /** Still to come, in order. */
    upcoming: v.array(deckEntry),
    /** Handed out in this round. */
    seen: v.array(deckEntry),
    /** The visitor's time zone, kept from their first visit. Days start at its midnight. */
    timeZone: v.optional(v.string()),
    /** The day `opened` and `sent` count, as YYYY-MM-DD in `timeZone`. */
    day: v.optional(v.string()),
    /** Gifts opened on `day`. */
    opened: v.optional(v.number()),
    /** Notes sent on `day`. */
    sent: v.optional(v.number()),
    /** This visitor's votes: 1 up, -1 down. */
    votes: v.optional(v.record(v.id('notes'), v.number())),
  }).index('by_visitor', ['visitorId']),
})
