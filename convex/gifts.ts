import { ConvexError, v } from 'convex/values'

import { internalMutation, mutation, query } from './_generated/server'
import type { MutationCtx, QueryCtx } from './_generated/server'
import type { Doc, Id } from './_generated/dataModel'
import { NOTE_MAX_LENGTH } from './daily'
import { choose } from './deck'
import { dailyLimit, left, rateLimiter } from './limits'
import { messages } from './messages'
import { dealableFor, hasLink } from './moderation'

/** How many notes one gift open reads, at most per try. */
const SAMPLE = 32
/** How many random samples to try before giving up on finding a note. */
const TRIES = 3
/** How many notes from before `rand` to upgrade per gift open. */
const UPGRADE_BATCH = 500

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

    await addSayings(ctx)
    await upgradeNotes(ctx)

    // A random sample of notes, less the visitor's own and ones voted down
    // (see moderation.ts), then one they haven't had lately (see deck.ts).
    const deck = await deckOf(ctx, visitorId)
    let picked: ReturnType<typeof choose<Doc<'notes'>>>
    for (let i = 0; i < TRIES && !picked; i++) {
      const sample = dealableFor(await sampleNotes(ctx), visitorId, deck?.votes)
      picked = choose(sample, recentOf(deck))
    }
    if (!picked) throw new Error('No note to deal')
    const { note, recent } = picked

    const views = (note.views ?? 0) + 1
    await ctx.db.patch(note._id, { views })
    const remembered = recent as Array<Id<'notes'>>
    if (deck) {
      await ctx.db.patch(deck._id, {
        recent: remembered,
        upcoming: undefined,
        seen: undefined,
      })
    } else await ctx.db.insert('decks', { visitorId, recent: remembered })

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

    await ctx.db.insert('notes', {
      text: note,
      views: 0,
      score: 0,
      visitorId,
      rand: Math.random(),
    })
    const { count } = await left(ctx, 'writeNote', visitorId, localMidnight)
    return { ok: true as const, notesLeft: count }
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
    const opened = recentOf(deck).includes(noteId)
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

/** The notes a visitor has had lately, including from an older deck. */
function recentOf(deck: Doc<'decks'> | null): Array<Id<'notes'>> {
  if (!deck) return []
  if (deck.recent) return deck.recent
  return (deck.seen ?? []).flatMap((e) => ('note' in e ? [e.note] : []))
}

/**
 * Up to SAMPLE notes, starting at a random point in their random order and
 * wrapping around to the start. With SAMPLE notes or fewer, that's all of
 * them.
 */
async function sampleNotes(ctx: QueryCtx) {
  const start = Math.random()
  const after = await ctx.db
    .query('notes')
    .withIndex('by_rand', (q) => q.gte('rand', start))
    .take(SAMPLE)
  if (after.length === SAMPLE) return after
  const before = await ctx.db
    .query('notes')
    .withIndex('by_rand', (q) => q.gte('rand', 0).lt('rand', start))
    .take(SAMPLE - after.length)
  return [...after, ...before]
}

/**
 * Adds the sayings in messages.ts to the notes the first time a gift is
 * opened, so there's always something to give.
 */
async function addSayings(ctx: MutationCtx) {
  const saying = await ctx.db
    .query('notes')
    .withIndex('by_writer', (q) => q.eq('visitorId', undefined))
    .first()
  if (saying) return
  for (const text of messages) {
    await ctx.db.insert('notes', {
      text,
      views: 0,
      score: 0,
      rand: Math.random(),
    })
  }
}

/**
 * Gives notes from before `rand` a place in the random order, a batch at a
 * time. Until then they can't be sampled. Once every note has one, this is a
 * single index lookup.
 */
async function upgradeNotes(ctx: MutationCtx) {
  const older = await ctx.db
    .query('notes')
    .withIndex('by_rand', (q) => q.eq('rand', undefined))
    .take(UPGRADE_BATCH)
  for (const note of older)
    await ctx.db.patch(note._id, { rand: Math.random() })
}
