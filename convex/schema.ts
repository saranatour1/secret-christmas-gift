import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

import { vReportReason } from './lib/moderation'
import { vNoteStatus, vReason } from './lib/verdict'

/**
 * One card in a deck, from before decks kept only recent notes. Image and
 * message cards are older still. Decks are rewritten without them the next
 * time that visitor opens a gift.
 */
export const deckEntry = v.union(
  v.object({ note: v.id('notes') }),
  v.object({ image: v.id('images') }),
  v.object({ message: v.string() }),
)

export default defineSchema({
  users: defineTable({
    visitorId: v.string(),
    ipHash: v.optional(v.string()),
  }),
  // Pictures from before gifts were notes. They're no longer dealt or added.
  images: defineTable({
    storageId: v.id('_storage'),
    alt: v.string(),
  }),
  // Kind notes. Nobody sees who wrote one. The sayings in lib/messages.ts are
  // notes too. A note voted down far enough stops being given out (see
  // lib/moderation.ts); delete one from the dashboard to take it out for good.
  notes: defineTable({
    text: v.string(),
    /** How many times the note has been opened, by anyone. */
    views: v.optional(v.number()),
    /** Upvotes minus downvotes. */
    score: v.optional(v.number()),
    /**
     * The writer's visitor ID (see model/users.ts), so they never get their
     * own note. It's never shown. The sayings have none.
     */
    visitorId: v.optional(v.string()),
    /**
     * Where the AI check is: see model/noteCheck.ts. Only approved notes are
     * given out. The sayings have none. Notes from before checks have none
     * either, and wait for model/noteCheck:checkOlderNotes.
     */
    status: v.optional(vNoteStatus),
    /** Why a rejected note was rejected. */
    reasons: v.optional(v.array(vReason)),
    /**
     * A random number from 0 to 1 that orders notes randomly, so a gift can
     * be picked from a small random sample instead of reading every note.
     * Notes from before it get one the next time a gift is opened.
     */
    rand: v.optional(v.number()),
    /**
     * When a person last decided on the note, approving or rejecting it in
     * the Convex dashboard (see model/review.ts). Unset while only the AI has.
     */
    reviewedAt: v.optional(v.number()),
    /**
     * How many visitors have reported the note since a person last decided
     * on it, and why. A note with any is in the review queue (see
     * model/review.ts).
     */
    reports: v.optional(v.number()),
    reportReasons: v.optional(v.array(vReportReason)),
    /**
     * The note's random address when it's shared: /n/<slug>. See lib/slugs.ts.
     * Notes from before it get one the first time they're given out, which
     * is before anyone can share them.
     */
    slug: v.optional(v.string()),
  })
    .index('by_status', ['status'])
    .index('by_slug', ['slug'])
    .index('by_reports', ['reports'])
    .index('by_score', ['score'])
    .index('by_rand', ['rand'])
    .index('by_writer', ['visitorId']),
  // Each visitor's own state: the notes they've had lately, and their votes.
  // Visitors are anonymous: `visitorId` comes from their session (see
  // users). Their daily limits are kept by the rate limiter component.
  decks: defineTable({
    visitorId: v.string(),
    /**
     * Their latest notes, oldest first, at most RECENT_MAX (see lib/deck.ts).
     */
    recent: v.optional(v.array(v.id('notes'))),
    /** This visitor's votes: 1 up, -1 down. */
    votes: v.optional(v.record(v.id('notes'), v.number())),
    /** Notes this visitor reported, which they never get again. */
    reported: v.optional(v.array(v.id('notes'))),
    // From before decks kept only recent notes, when they held every card
    // still to come and every card seen this round. Cleared on next use.
    upcoming: v.optional(v.array(deckEntry)),
    seen: v.optional(v.array(deckEntry)),
    // From before the rate limiter, when decks counted each day's gifts and
    // notes. No longer written; kept so existing decks still validate.
    timeZone: v.optional(v.string()),
    day: v.optional(v.string()),
    opened: v.optional(v.number()),
    sent: v.optional(v.number()),
  }).index('by_visitor', ['visitorId']),
})
