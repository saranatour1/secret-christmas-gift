import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

/**
 * One card in a deck, from before draws were rows of their own. Image and
 * message cards are older still. Decks are rewritten without them the next
 * time that visitor opens a gift or votes (see `upgradeDeck` in draw.ts).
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
  // notes too. A note voted down far enough stops being given out (see
  // moderation.ts); delete one from the dashboard to take it out for good.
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
    /**
     * Whether the note is in the pool that gifts are drawn from (see
     * draw.ts). Unset on notes from before the pool, which are added a batch
     * at a time as gifts are opened.
     */
    inPool: v.optional(v.boolean()),
    /** From when gifts were picked from a random sample. No longer written. */
    rand: v.optional(v.number()),
  })
    .index('by_writer', ['visitorId'])
    .index('by_pool', ['inPool']),
  // Each visitor's own state. Visitors are anonymous: `visitorId` is a
  // random ID kept in their browser. Their daily limits are kept by the rate
  // limiter component; the notes they've had are in `draws`, and their votes
  // in `votes`.
  decks: defineTable({
    visitorId: v.string(),
    /** Which round they're in. Every note comes once per round. */
    round: v.optional(v.number()),
    /** How many notes they've had this round. */
    drawn: v.optional(v.number()),
    /** The last note they had, so a new round doesn't start with it. */
    lastNote: v.optional(v.id('notes')),
    // From before draws and votes were rows of their own. Moved into those
    // rows and cleared on next use.
    recent: v.optional(v.array(v.id('notes'))),
    votes: v.optional(v.record(v.id('notes'), v.number())),
    upcoming: v.optional(v.array(deckEntry)),
    seen: v.optional(v.array(deckEntry)),
    // From before the rate limiter, when decks counted each day's gifts and
    // notes. No longer written; kept so existing decks still validate.
    timeZone: v.optional(v.string()),
    day: v.optional(v.string()),
    opened: v.optional(v.number()),
    sent: v.optional(v.number()),
  }).index('by_visitor', ['visitorId']),
  // Each note a visitor has been given, once per round.
  draws: defineTable({
    visitorId: v.string(),
    note: v.id('notes'),
    round: v.number(),
  }).index('by_visitor_note', ['visitorId', 'note', 'round']),
  // Each visitor's vote on a note they've opened: 1 up, -1 down.
  votes: defineTable({
    visitorId: v.string(),
    note: v.id('notes'),
    value: v.number(),
  }).index('by_visitor_note', ['visitorId', 'note']),
})
