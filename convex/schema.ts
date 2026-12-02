import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

import { vReportReason } from './moderation'
import { vNoteStatus, vReason } from './verdict'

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
  // One per visitor, who may have several sessions (see auth.ts). A new
  // session from an IP address a user started from before goes to that
  // user. Notes, decks and daily limits are keyed on `visitorId`: the user's
  // own ID, or, for a visitor from before sessions, the random ID their
  // browser used to send.
  users: defineTable({
    visitorId: v.string(),
    /** A keyed hash of the IP address the user's first session came from. */
    ipHash: v.optional(v.string()),
  })
    .index('by_visitor', ['visitorId'])
    .index('by_ip', ['ipHash']),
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
    /**
     * Where the AI check is: see noteCheck.ts. Only approved notes are given
     * out. The sayings have none. Notes from before checks have none either,
     * and wait for noteCheck:checkOlderNotes.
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
     * the Convex dashboard (see review.ts). Unset while only the AI has.
     */
    reviewedAt: v.optional(v.number()),
    /**
     * How many visitors have reported the note since a person last decided
     * on it, and why. A note with any is in the review queue (see review.ts).
     */
    reports: v.optional(v.number()),
    reportReasons: v.optional(v.array(vReportReason)),
  })
    .index('by_status', ['status'])
    .index('by_reports', ['reports'])
    .index('by_rand', ['rand'])
    .index('by_writer', ['visitorId']),
  // Each visitor's own state: the notes they've had lately, and their votes.
  // Visitors are anonymous: `visitorId` comes from their session (see
  // users). Their daily limits are kept by the rate limiter component.
  decks: defineTable({
    visitorId: v.string(),
    /** Their latest notes, oldest first, at most RECENT_MAX (see deck.ts). */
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
