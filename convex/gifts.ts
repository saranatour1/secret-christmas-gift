import { ConvexError, v } from 'convex/values'
import type { Infer } from 'convex/values'

import { internalMutation, mutation, query } from './_generated/server'
import type { QueryCtx } from './_generated/server'
import type { Id } from './_generated/dataModel'
import { NOTE_MAX_LENGTH } from './daily'
import { deal } from './deck'
import { dailyLimit, left, rateLimiter } from './limits'
import { messages } from './messages'
import { dealableFor, hasLink } from './moderation'
import { comfortFor, submitNote } from './noteCheck'
import { signalsDistress } from './distress'
import { clean } from './verdict'
import type { deckEntry } from './schema'

type Entry = Infer<typeof deckEntry>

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
 * Opens the visitor's next gift: a note from their own shuffled deck of every
 * note. Nothing repeats until they've seen them all. Counts toward their daily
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

    // The sayings in messages.ts join the notes the first time a gift is
    // opened, so there's always something to give.
    let notes = await ctx.db.query('notes').collect()
    if (!notes.some((n) => n.visitorId === undefined)) {
      for (const text of messages) {
        await ctx.db.insert('notes', { text, views: 0, score: 0 })
      }
      notes = await ctx.db.query('notes').collect()
    }
    // Not their own notes, nor ones voted down: see moderation.ts.
    const deck = await deckOf(ctx, visitorId)
    notes = dealableFor(notes, visitorId, deck?.votes)

    const dealt = deal(
      { upcoming: deck?.upcoming ?? [], seen: deck?.seen ?? [] },
      notes.map((n): Entry => ({ note: n._id })),
      keyOf,
    )
    const next = dealt && 'note' in dealt.next ? dealt.next.note : undefined
    const note = notes.find((n) => n._id === next)
    if (!dealt || !note) throw new Error('No note to deal')

    const views = (note.views ?? 0) + 1
    await ctx.db.patch(note._id, { views })
    const cards = { upcoming: dealt.upcoming, seen: dealt.seen }
    if (deck) await ctx.db.patch(deck._id, cards)
    else await ctx.db.insert('decks', { visitorId, ...cards })

    const gifts = await left(ctx, 'openGift', visitorId, localMidnight)
    return {
      kind: 'note' as const,
      id: note._id,
      text: note.text,
      views,
      score: note.score ?? 0,
      myVote: deck?.votes?.[note._id] ?? 0,
      giftsLeft: gifts.count,
      nextGiftIn: gifts.wait,
    }
  },
})

/**
 * Adds an anonymous note to every other visitor's pool once the AI check
 * approves it (see noteCheck.ts). Nobody sees who wrote it. Counts toward the
 * visitor's daily limit for notes. A note that reads as its writer struggling
 * is never saved or counted: the writer gets support and a kind note instead.
 */
export const writeNote = mutation({
  args: { ...visitor, text: v.string() },
  returns: v.union(
    v.object({
      ok: v.literal(true),
      status: v.literal('pending'),
      noteId: v.id('notes'),
      notesLeft: v.number(),
    }),
    v.object({
      ok: v.literal(true),
      status: v.literal('distress'),
      comfort: v.string(),
      notesLeft: v.number(),
    }),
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
    const note = clean(text).trim()
    if (signalsDistress(note)) {
      const { count } = await left(ctx, 'writeNote', visitorId, localMidnight)
      return {
        ok: true as const,
        status: 'distress' as const,
        comfort: await comfortFor(ctx, visitorId, Math.random() * 2 ** 31),
        notesLeft: count,
      }
    }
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

    const noteId = await submitNote(ctx, { text: note, visitorId })
    const { count } = await left(ctx, 'writeNote', visitorId, localMidnight)
    return {
      ok: true as const,
      status: 'pending' as const,
      noteId,
      notesLeft: count,
    }
  },
})

/**
 * Sets the visitor's vote on a note they've opened this round: 1 up, -1 down,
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
    const deck = await deckOf(ctx, visitorId)
    const opened = deck?.seen.some((e) => 'note' in e && e.note === noteId)
    if (!deck || !opened) {
      throw new ConvexError('Only notes you have opened can be voted on')
    }
    const note = await ctx.db.get(noteId)
    if (!note) throw new ConvexError('That note is gone')

    const before = deck.votes?.[noteId] ?? 0
    const score = (note.score ?? 0) - before + value
    await ctx.db.patch(noteId, { score })
    const votes = Object.fromEntries(
      Object.entries(deck.votes ?? {}).filter(([id]) => id !== noteId),
    ) as Record<Id<'notes'>, number>
    if (value !== 0) votes[noteId] = value
    await ctx.db.patch(deck._id, { votes })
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

function deckOf(ctx: QueryCtx, visitorId: string) {
  return ctx.db
    .query('decks')
    .withIndex('by_visitor', (q) => q.eq('visitorId', visitorId))
    .unique()
}

function keyOf(entry: Entry) {
  if ('note' in entry) return entry.note
  return 'image' in entry ? entry.image : `message:${entry.message}`
}
