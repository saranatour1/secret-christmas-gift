import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

import { vNoteStatus, vReason } from './verdict'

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
     * Where the AI check is: see noteCheck.ts. Only approved notes are given
     * out. The sayings have none. Notes from before checks have none either,
     * and wait for noteCheck:checkOlderNotes.
     */
    status: v.optional(vNoteStatus),
    /** Why a rejected note was rejected. */
    reasons: v.optional(v.array(vReason)),
  }).index('by_status', ['status']),
  // Each visitor's own state: their shuffled deck of notes and their votes.
  // Visitors are anonymous: `visitorId` is a random ID kept in their
  // browser. Their daily limits are kept by the rate limiter component.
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
