import { ConvexError, v } from 'convex/values'

import { internalMutation, mutation, query } from './_generated/server'
import type { MutationCtx, QueryCtx } from './_generated/server'
import type { Doc, Id } from './_generated/dataModel'
import { NOTE_MAX_LENGTH } from './daily'
import { choose } from './deck'
import { dailyLimit, left, rateLimiter } from './limits'
import { messages } from './messages'
import { dealableFor, hasLink, isShareable, vReportReason } from './moderation'
import { comfortFor, submitNote } from './noteCheck'
import { signalsDistress } from './distress'
import { newSlug } from './slugs'
import { visitorOf } from './users'
import { clean } from './verdict'

/** How many notes one gift open reads, at most per try. */
const SAMPLE = 32
/** How many random samples to try before giving up on finding a note. */
const TRIES = 3
/** How many notes from before `rand` to upgrade per gift open. */
const UPGRADE_BATCH = 500

/**
 * When the visitor's days start: their local midnight today, in milliseconds
 * since 1970. Who they are comes from their session: see users.ts.
 */
const visitor = { localMidnight: v.number() }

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
  handler: async (ctx, { localMidnight }) => {
    const visitorId = await visitorOf(ctx)
    const gifts = await left(ctx, 'draw_session', visitorId, localMidnight)
    const notes = await left(ctx, 'submit_session', visitorId, localMidnight)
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
 * limit, and toward the note's views. Over the limit, it throws the rate
 * limiter's error: see limits.ts.
 */
export const openNext = mutation({
  args: visitor,
  returns: v.object({
    kind: v.literal('note'),
    id: v.id('notes'),
    /** Where the note is shared: /n/<slug>. */
    slug: v.string(),
    text: v.string(),
    views: v.number(),
    score: v.number(),
    myVote: v.number(),
    giftsLeft: v.number(),
    nextGiftIn: v.number(),
  }),
  handler: async (ctx, { localMidnight }) => {
    const visitorId = await visitorOf(ctx)
    await rateLimiter.limit(ctx, 'draw_session', {
      key: visitorId,
      config: dailyLimit('draw_session', localMidnight),
      throws: true,
    })

    await addSayings(ctx)
    await upgradeNotes(ctx)

    // A random sample of notes, less the visitor's own and ones voted down
    // (see moderation.ts), then one they haven't had lately (see deck.ts).
    const deck = await deckOf(ctx, visitorId)
    let picked: ReturnType<typeof choose<Doc<'notes'>>>
    for (let i = 0; i < TRIES && !picked; i++) {
      const sample = dealableFor(
        await sampleNotes(ctx),
        visitorId,
        deck?.votes,
        deck?.reported,
      )
      picked = choose(sample, recentOf(deck))
    }
    if (!picked) throw new Error('No note to deal')
    const { note, recent } = picked

    const views = (note.views ?? 0) + 1
    // A note from before slugs gets one now, before anyone can share it.
    const slug = note.slug ?? (await newSlug(ctx))
    await ctx.db.patch(note._id, { views, slug })
    const remembered = recent as Array<Id<'notes'>>
    if (deck) {
      await ctx.db.patch(deck._id, {
        recent: remembered,
        upcoming: undefined,
        seen: undefined,
      })
    } else await ctx.db.insert('decks', { visitorId, recent: remembered })

    const gifts = await left(ctx, 'draw_session', visitorId, localMidnight)
    return {
      kind: 'note' as const,
      id: note._id,
      slug,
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
 * visitor's daily limit for notes, toward everyone's together, and toward
 * the AI check's budget. Over any of them, it throws the rate limiter's
 * error: see limits.ts. A note that reads as its writer struggling is never
 * saved or counted: the writer gets support and a kind note instead.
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
        v.literal('empty'),
        v.literal('too-long'),
        v.literal('link'),
      ),
      notesLeft: v.number(),
    }),
  ),
  handler: async (ctx, { localMidnight, text }) => {
    const visitorId = await visitorOf(ctx)
    const note = clean(text).trim()
    if (signalsDistress(note)) {
      const { count } = await left(
        ctx,
        'submit_session',
        visitorId,
        localMidnight,
      )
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
      const { count } = await left(
        ctx,
        'submit_session',
        visitorId,
        localMidnight,
      )
      return { ok: false as const, reason: problem, notesLeft: count }
    }

    await rateLimiter.limit(ctx, 'submit_session', {
      key: visitorId,
      config: dailyLimit('submit_session', localMidnight),
      throws: true,
    })
    await rateLimiter.limit(ctx, 'submit_global', { throws: true })

    await rateLimiter.limit(ctx, 'ai_check_global', { throws: true })
    await rateLimiter.limit(ctx, 'ai_check_global_daily', { throws: true })

    const noteId = await submitNote(ctx, { text: note, visitorId })
    const { count } = await left(
      ctx,
      'submit_session',
      visitorId,
      localMidnight,
    )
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
    noteId: v.id('notes'),
    value: v.union(v.literal(1), v.literal(0), v.literal(-1)),
  },
  returns: v.object({ score: v.number(), myVote: v.number() }),
  handler: async (ctx, { noteId, value }) => {
    const visitorId = await visitorOf(ctx)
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

/**
 * Reports a note the visitor has opened lately. They never get it again. A
 * written note goes into the review queue (see review.ts), and stops being
 * given out once PULL_AT_REPORTS visitors have reported it, until a person
 * decides. Reporting the same note again changes nothing. Counts toward the
 * visitor's daily reports; over that, it throws the rate limiter's error.
 */
export const report = mutation({
  args: { noteId: v.id('notes'), reason: vReportReason },
  returns: v.null(),
  handler: async (ctx, { noteId, reason }) => {
    const visitorId = await visitorOf(ctx)
    const deck = await deckOf(ctx, visitorId)
    if (!deck || !recentOf(deck).includes(noteId)) {
      throw new ConvexError('Only notes you have opened can be reported')
    }
    const note = await ctx.db.get(noteId)
    if (!note) throw new ConvexError('That note is gone')
    const reported = deck.reported ?? []
    if (reported.includes(noteId)) return null

    await rateLimiter.limit(ctx, 'report_session', {
      key: visitorId,
      throws: true,
    })
    await ctx.db.patch(deck._id, { reported: [...reported, noteId] })
    // The built-in sayings are always given out, so theirs aren't counted.
    if (note.visitorId !== undefined) {
      await ctx.db.patch(noteId, {
        reports: (note.reports ?? 0) + 1,
        reportReasons: [...new Set([...(note.reportReasons ?? []), reason])],
      })
    }
    return null
  },
})

/**
 * The note at /n/<slug>, while it can be shared. Only a slug finds it: a
 * note's `_id` doesn't.
 */
export const shared = query({
  args: { slug: v.string() },
  returns: v.union(v.object({ text: v.string() }), v.null()),
  handler: async (ctx, { slug }) => {
    const note = await ctx.db
      .query('notes')
      .withIndex('by_slug', (q) => q.eq('slug', slug))
      .unique()
    return note && isShareable(note) ? { text: note.text } : null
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
      slug: await newSlug(ctx),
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
