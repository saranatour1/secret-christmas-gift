import { ConvexError, v } from 'convex/values'
import type { Infer } from 'convex/values'

import { internalMutation, mutation, query } from './_generated/server'
import type { MutationCtx, QueryCtx } from './_generated/server'
import type { Doc, Id } from './_generated/dataModel'
import {
  GIFTS_PER_DAY,
  NOTES_PER_DAY,
  NOTE_MAX_LENGTH,
  dayIn,
  isTimeZone,
  usageOn,
} from './daily'
import { deal } from './deck'
import { messages } from './messages'
import type { deckEntry } from './schema'

type Entry = Infer<typeof deckEntry>

/** Who is asking: their browser's visitor ID and its time zone. */
const visitor = { visitorId: v.string(), timeZone: v.string() }

/** Gifts and notes the visitor has left today. */
export const today = query({
  args: visitor,
  returns: v.object({ giftsLeft: v.number(), notesLeft: v.number() }),
  handler: async (ctx, { visitorId, timeZone }) => {
    checkVisitor(visitorId)
    const deck = await deckOf(ctx, visitorId)
    const usage = usageToday(deck, timeZone)
    return {
      giftsLeft: Math.max(0, GIFTS_PER_DAY - usage.opened),
      notesLeft: Math.max(0, NOTES_PER_DAY - usage.sent),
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
    }),
    v.object({ kind: v.literal('limit') }),
  ),
  handler: async (ctx, { visitorId, timeZone }) => {
    checkVisitor(visitorId)
    const deck = await deckOf(ctx, visitorId)
    const usage = usageToday(deck, timeZone)
    if (usage.opened >= GIFTS_PER_DAY) return { kind: 'limit' as const }

    // The sayings in messages.ts join the notes the first time a gift is
    // opened, so there's always something to give.
    let notes = await ctx.db.query('notes').collect()
    if (!notes.some((n) => n.visitorId === undefined)) {
      for (const text of messages) {
        await ctx.db.insert('notes', { text, views: 0, score: 0 })
      }
      notes = await ctx.db.query('notes').collect()
    }
    // Nobody gets a note they wrote themselves.
    notes = notes.filter((n) => n.visitorId !== visitorId)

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
    const opened = usage.opened + 1
    await saveDeck(ctx, deck, visitorId, timeZone, {
      upcoming: dealt.upcoming,
      seen: dealt.seen,
      day: usage.day,
      opened,
      sent: usage.sent,
    })

    return {
      kind: 'note' as const,
      id: note._id,
      text: note.text,
      views,
      score: note.score ?? 0,
      myVote: deck?.votes?.[note._id] ?? 0,
      giftsLeft: GIFTS_PER_DAY - opened,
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
      ),
      notesLeft: v.number(),
    }),
  ),
  handler: async (ctx, { visitorId, timeZone, text }) => {
    checkVisitor(visitorId)
    const deck = await deckOf(ctx, visitorId)
    const usage = usageToday(deck, timeZone)
    const notesLeft = Math.max(0, NOTES_PER_DAY - usage.sent)
    const note = text.trim()
    if (notesLeft === 0)
      return { ok: false as const, reason: 'limit' as const, notesLeft }
    if (!note)
      return { ok: false as const, reason: 'empty' as const, notesLeft }
    if (note.length > NOTE_MAX_LENGTH) {
      return { ok: false as const, reason: 'too-long' as const, notesLeft }
    }

    await ctx.db.insert('notes', { text: note, views: 0, score: 0, visitorId })
    await saveDeck(ctx, deck, visitorId, timeZone, {
      day: usage.day,
      opened: usage.opened,
      sent: usage.sent + 1,
    })
    return { ok: true as const, notesLeft: notesLeft - 1 }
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

/**
 * Today's usage, in the time zone the visitor first came from. Keeping that
 * zone stops a changed clock from resetting the limits early.
 */
function usageToday(deck: Doc<'decks'> | null, timeZone: string) {
  return usageOn(deck, dayIn(deck?.timeZone ?? timeZone, Date.now()))
}

async function saveDeck(
  ctx: MutationCtx,
  deck: Doc<'decks'> | null,
  visitorId: string,
  timeZone: string,
  fields: Partial<Omit<Doc<'decks'>, '_id' | '_creationTime' | 'visitorId'>>,
) {
  // The first time zone seen for a visitor is kept, including for decks
  // dealt before there were daily limits.
  const zone = deck?.timeZone ?? (isTimeZone(timeZone) ? timeZone : 'UTC')
  if (deck) {
    await ctx.db.patch(deck._id, { ...fields, timeZone: zone })
    return
  }
  await ctx.db.insert('decks', {
    visitorId,
    upcoming: [],
    seen: [],
    timeZone: zone,
    ...fields,
  })
}

function keyOf(entry: Entry) {
  if ('note' in entry) return entry.note
  return 'image' in entry ? entry.image : `message:${entry.message}`
}
