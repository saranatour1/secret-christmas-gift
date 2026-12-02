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
  // One per anonymous session (see auth.ts). Notes, decks and daily limits
  // are keyed on `visitorId`: the user's own ID, or, for a visitor from
  // before sessions, the random ID their browser used to send.
  users: defineTable({
    visitorId: v.string(),
    /** A keyed hash of the IP address the session was started from. */
    ipHash: v.optional(v.string()),
  }).index('by_visitor', ['visitorId']),
  // Pictures uploaded with scripts/add-gift-images.sh. Gifts are notes now,
  // so these are no longer dealt.
  images: defineTable({
    storageId: v.id('_storage'),
    alt: v.string(),
  }),
  // Kind notes. Nobody sees who wrote one. The sayings in messages.ts are
  // notes too. A note voted down far enough stops being given out (see
  // moderation.ts); delete one from the dashboard to take it out for good.
  notes: defineTable({
    text: v.string(),
    /** How many times the note has been opened, by anyone. */
    views: v.optional(v.number()),
    /** Upvotes minus downvotes. */
    score: v.optional(v.number()),
    /**
     * The writer's visitor ID (see users), so they never get their own note.
     * It's never shown. The sayings have none.
     */
    visitorId: v.optional(v.string()),
  }),
  // Each visitor's own state: their shuffled deck of notes and their votes.
  // Visitors are anonymous: `visitorId` comes from their session (see
  // users). Their daily limits are kept by the rate limiter component.
  decks: defineTable({
    visitorId: v.string(),
    /** Still to come, in order. */
    upcoming: v.array(deckEntry),
    /** Handed out in this round. */
    seen: v.array(deckEntry),
    /** This visitor's votes: 1 up, -1 down. */
    votes: v.optional(v.record(v.id('notes'), v.number())),
    // From before the rate limiter, when decks counted each day's gifts and
    // notes. No longer written; kept so existing decks still validate.
    timeZone: v.optional(v.string()),
    day: v.optional(v.string()),
    opened: v.optional(v.number()),
    sent: v.optional(v.number()),
  }).index('by_visitor', ['visitorId']),
})
