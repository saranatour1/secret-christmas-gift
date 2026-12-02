import { ConvexError, v } from 'convex/values'

import { internalMutation, mutation, query } from './_generated/server'
import { NOTE_MAX_LENGTH } from './daily'
import {
  drawNote,
  hasOpened,
  setVote,
  syncPool,
  upgradeDeck,
  voteOf,
} from './draw'
import { dailyLimit, left, rateLimiter } from './limits'
import { hasLink } from './moderation'

/**
 * Who is asking: their browser's visitor ID, and their local midnight today
 * (in milliseconds since 1970), which is when their days start.
 */
const visitor = { visitorId: v.string(), localMidnight: v.number() }

/**
 * Gifts and notes the visitor has left today, and how long until their next
 * gift when they have none left, in milliseconds.
 */
export const today = query({
  args: visitor,
  returns: v.object({
    giftsLeft: v.number(),
    notesLeft: v.number(),
    nextGiftIn: v.number(),
  }),
  handler: async (ctx, { visitorId, localMidnight }) => {
    checkVisitor(visitorId)
    const gifts = await left(ctx, 'openGift', visitorId, localMidnight)
    const notes = await left(ctx, 'writeNote', visitorId, localMidnight)
    return {
      giftsLeft: gifts.count,
      notesLeft: notes.count,
      nextGiftIn: gifts.wait,
    }
  },
})

/**
 * Opens the visitor's next gift: a random note they haven't had this round
 * (see draw.ts). Nothing repeats until they've had them all. Counts toward their daily
 * limit, and toward the note's views.
 */
export const openNext = mutation({
  args: visitor,
  returns: v.union(
    v.object({
      kind: v.literal('note'),
      id: v.id('notes'),
      text: v.string(),
      views: v.number(),
      score: v.number(),
      myVote: v.number(),
      giftsLeft: v.number(),
      nextGiftIn: v.number(),
    }),
    v.object({ kind: v.literal('limit'), nextGiftIn: v.number() }),
  ),
  handler: async (ctx, { visitorId, localMidnight }) => {
    checkVisitor(visitorId)
    const allowed = await rateLimiter.limit(ctx, 'openGift', {
      key: visitorId,
      config: dailyLimit('openGift', localMidnight),
    })
    if (!allowed.ok) {
      return {
        kind: 'limit' as const,
        nextGiftIn: Math.ceil(allowed.retryAfter),
      }
    }

    const note = await drawNote(ctx, visitorId)
    if (!note) throw new Error('No note to deal')

    const views = (note.views ?? 0) + 1
    await ctx.db.patch(note._id, { views })

    const gifts = await left(ctx, 'openGift', visitorId, localMidnight)
    return {
      kind: 'note' as const,
      id: note._id,
      text: note.text,
      views,
      score: note.score ?? 0,
      myVote: await voteOf(ctx, visitorId, note._id),
      giftsLeft: gifts.count,
      nextGiftIn: gifts.wait,
    }
  },
})

/**
 * Adds an anonymous note to every other visitor's pool. Nobody sees who wrote
 * it. Counts toward the visitor's daily limit for notes.
 */
export const writeNote = mutation({
  args: { ...visitor, text: v.string() },
  returns: v.union(
    v.object({ ok: v.literal(true), notesLeft: v.number() }),
    v.object({
      ok: v.literal(false),
      reason: v.union(
        v.literal('limit'),
        v.literal('empty'),
        v.literal('too-long'),
        v.literal('link'),
      ),
      notesLeft: v.number(),
    }),
  ),
  handler: async (ctx, { visitorId, localMidnight, text }) => {
    checkVisitor(visitorId)
    const note = text.trim()
    // A note that can't be sent doesn't count toward the limit.
    const problem = !note
      ? ('empty' as const)
      : note.length > NOTE_MAX_LENGTH
        ? ('too-long' as const)
        : hasLink(note)
          ? ('link' as const)
          : undefined
    if (problem) {
      const { count } = await left(ctx, 'writeNote', visitorId, localMidnight)
      return { ok: false as const, reason: problem, notesLeft: count }
    }

    const allowed = await rateLimiter.limit(ctx, 'writeNote', {
      key: visitorId,
      config: dailyLimit('writeNote', localMidnight),
    })
    if (!allowed.ok) {
      return { ok: false as const, reason: 'limit' as const, notesLeft: 0 }
    }

    const id = await ctx.db.insert('notes', {
      text: note,
      views: 0,
      score: 0,
      visitorId,
    })
    const written = await ctx.db.get(id)
    if (written) await syncPool(ctx, written)
    const { count } = await left(ctx, 'writeNote', visitorId, localMidnight)
    return { ok: true as const, notesLeft: count }
  },
})

/**
 * Sets the visitor's vote on a note they've opened: 1 up, -1 down,
 * 0 to take it back. One vote per visitor per note.
 */
export const vote = mutation({
  args: {
    visitorId: v.string(),
    noteId: v.id('notes'),
    value: v.union(v.literal(1), v.literal(0), v.literal(-1)),
  },
  returns: v.object({ score: v.number(), myVote: v.number() }),
  handler: async (ctx, { visitorId, noteId, value }) => {
    checkVisitor(visitorId)
    await upgradeDeck(ctx, visitorId)
    if (!(await hasOpened(ctx, visitorId, noteId))) {
      throw new ConvexError('Only notes you have opened can be voted on')
    }
    const note = await ctx.db.get(noteId)
    if (!note) throw new ConvexError('That note is gone')

    const before = await setVote(ctx, visitorId, noteId, value)
    const score = (note.score ?? 0) - before + value
    await ctx.db.patch(noteId, { score })
    await syncPool(ctx, { ...note, score })
    return { score, myVote: value }
  },
})

/** Used by scripts/add-gift-images.sh: where to upload a file. */
export const generateUploadUrl = internalMutation({
  args: {},
  returns: v.string(),
  handler: (ctx) => ctx.storage.generateUploadUrl(),
})

/** Used by scripts/add-gift-images.sh: adds an uploaded file to the pool. */
export const addImage = internalMutation({
  args: { storageId: v.id('_storage'), alt: v.string() },
  returns: v.id('images'),
  handler: (ctx, args) => ctx.db.insert('images', args),
})

function checkVisitor(visitorId: string) {
  if (visitorId.length === 0 || visitorId.length > 64) {
    throw new ConvexError('Invalid visitor ID')
  }
}
