// Giving out notes without reading every note. The notes that can be given
// out are kept in a pool, counted and ordered by the aggregate component, so
// the n-th one can be found in a few reads however many notes there are.
// Each visitor's draws and votes are rows of their own, one per note, so
// nothing a visitor keeps grows into one long array.

import { DirectAggregate } from '@convex-dev/aggregate'
import type { Item } from '@convex-dev/aggregate'

import { components } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import type { MutationCtx, QueryCtx } from './_generated/server'
import { messages } from './messages'
import { isDrawable } from './moderation'

/** Random picks from the whole pool to try before scanning for a note. */
export const TRIES = 8
/**
 * How many notes in a row a scan looks through when the random picks found
 * nothing. With this many notes or fewer in the pool, a scan sees them all.
 */
export const SCAN = 64
/** How many notes from before the pool to add to it per gift open. */
export const BACKFILL = 100

/**
 * Every note that can be given out, by when it was written. Keep it in step
 * with `isDrawable` by calling `syncPool` whenever a note changes in a way
 * that could change what `isDrawable` says about it.
 */
export const pool = new DirectAggregate<{ Key: number; Id: Id<'notes'> }>(
  components.aggregate,
  { name: 'pool' },
)

type PoolItem = Item<number, Id<'notes'>>

/**
 * Puts `note` in the pool or takes it out, as `isDrawable` says. Pass the
 * note as it is after any change.
 */
export async function syncPool(ctx: MutationCtx, note: Doc<'notes'>) {
  const inPool = isDrawable(note)
  if (note.inPool === inPool) return
  const item = { key: note._creationTime, id: note._id }
  if (inPool) await pool.insertIfDoesNotExist(ctx, item)
  else await pool.deleteIfExists(ctx, item)
  await ctx.db.patch(note._id, { inPool })
}

/** What a visitor may be given in one search for a note. */
type Rules = {
  visitorId: string
  round: number
  /** A note not to give, so a new round doesn't start with the last note. */
  avoid?: Id<'notes'>
  /** Whether notes the visitor voted down may be given. */
  downvoted: boolean
}

/**
 * Draws the visitor's next note and records it. Each note in the pool is
 * equally likely, except the visitor's own, ones they've had this round, and
 * ones they voted down. Nothing repeats until they've had every note; then a
 * new round starts, which doesn't start with the last note unless it's the
 * only one. Notes they voted down come only when there's nothing else. Null
 * when the pool is empty.
 */
export async function drawNote(ctx: MutationCtx, visitorId: string) {
  await addSayings(ctx)
  await backfillPool(ctx)
  const size = await pool.count(ctx)
  if (size === 0) return null

  const deck = await upgradeDeck(ctx, visitorId)
  const current = deck?.round ?? 0
  const drawn = deck?.drawn ?? 0
  const lastNote = deck?.lastNote
  const places =
    drawn > 0
      ? [
          { round: current, avoid: undefined },
          { round: current + 1, avoid: lastNote },
          { round: current + 1, avoid: undefined },
        ]
      : [
          { round: current, avoid: lastNote },
          { round: current, avoid: undefined },
        ]
  for (const downvoted of [false, true]) {
    for (const { round, avoid } of places) {
      const note = await find(ctx, size, {
        visitorId,
        round,
        avoid,
        downvoted,
      })
      if (!note) continue
      await ctx.db.insert('draws', { visitorId, note: note._id, round })
      const state = {
        round,
        drawn: round === current ? drawn + 1 : 1,
        lastNote: note._id,
      }
      if (deck) await ctx.db.patch(deck._id, state)
      else await ctx.db.insert('decks', { visitorId, ...state })
      return note
    }
  }
  return null
}

/** Whether the visitor has ever been given `note`. */
export async function hasOpened(
  ctx: QueryCtx,
  visitorId: string,
  note: Id<'notes'>,
) {
  const draw = await ctx.db
    .query('draws')
    .withIndex('by_visitor_note', (q) =>
      q.eq('visitorId', visitorId).eq('note', note),
    )
    .first()
  return draw !== null
}

/** The visitor's vote on `note`: 1 up, -1 down, 0 none. */
export async function voteOf(
  ctx: QueryCtx,
  visitorId: string,
  note: Id<'notes'>,
) {
  const vote = await voteRow(ctx, visitorId, note)
  return vote?.value ?? 0
}

/** Sets the visitor's vote on `note`, and returns the vote it replaced. */
export async function setVote(
  ctx: MutationCtx,
  visitorId: string,
  note: Id<'notes'>,
  value: number,
) {
  const vote = await voteRow(ctx, visitorId, note)
  if (vote && value === 0) await ctx.db.delete(vote._id)
  else if (vote) await ctx.db.patch(vote._id, { value })
  else if (value !== 0) await ctx.db.insert('votes', { visitorId, note, value })
  return vote?.value ?? 0
}

/**
 * Rewrites a deck from before draws and votes were rows of their own: the
 * notes it remembers become draws in this round, and its votes become rows.
 * The old arrays only ever held what a single gift open could read, so this
 * is bounded too. Returns the deck, or null if the visitor has none.
 */
export async function upgradeDeck(ctx: MutationCtx, visitorId: string) {
  const deck = await ctx.db
    .query('decks')
    .withIndex('by_visitor', (q) => q.eq('visitorId', visitorId))
    .unique()
  if (!deck || deck.round !== undefined) return deck

  const remembered = [
    ...(deck.seen ?? []).flatMap((e) => ('note' in e ? [e.note] : [])),
    ...(deck.recent ?? []),
  ]
  const opened = [...new Set(remembered)]
  for (const note of opened) {
    await ctx.db.insert('draws', { visitorId, note, round: 0 })
  }
  for (const [note, value] of Object.entries(deck.votes ?? {})) {
    if (value === 0) continue
    await ctx.db.insert('votes', {
      visitorId,
      note: note as Id<'notes'>,
      value,
    })
  }
  const upgraded = {
    round: 0,
    drawn: opened.length,
    lastNote: remembered.at(-1),
    recent: undefined,
    seen: undefined,
    upcoming: undefined,
    votes: undefined,
  }
  await ctx.db.patch(deck._id, upgraded)
  return { ...deck, ...upgraded }
}

/**
 * A note the rules allow: first by picking at random from the whole pool,
 * which is uniform over what's allowed, then, when that finds nothing, by
 * scanning SCAN notes in a row from a random place. A scan only happens once
 * nearly every note is ruled out, and with SCAN notes or fewer it sees the
 * whole pool, so a round ends only when nothing is left.
 */
async function find(ctx: MutationCtx, size: number, rules: Rules) {
  const picks = await pool.atBatch(
    ctx,
    Array.from({ length: Math.min(TRIES, size) }, () => ({
      offset: Math.floor(Math.random() * size),
    })),
  )
  for (const item of picks) {
    const note = await allowed(ctx, item, rules)
    if (note) return note
  }
  for (const item of await scan(ctx, size)) {
    const note = await allowed(ctx, item, rules)
    if (note) return note
  }
  return null
}

/** Up to SCAN pool items in a row from a random place, wrapping around. */
async function scan(ctx: QueryCtx, size: number) {
  const start = await pool.at(ctx, Math.floor(Math.random() * size))
  const from = { key: start.key, id: start.id }
  const after = await pool.paginate(ctx, {
    bounds: { lower: { ...from, inclusive: true } },
    pageSize: SCAN,
  })
  if (after.page.length >= SCAN || after.page.length >= size) return after.page
  const before = await pool.paginate(ctx, {
    bounds: { upper: { ...from, inclusive: false } },
    pageSize: SCAN - after.page.length,
  })
  return [...after.page, ...before.page]
}

/** The note behind `item`, if the rules let the visitor have it. */
async function allowed(ctx: MutationCtx, item: PoolItem, rules: Rules) {
  const note = await ctx.db.get(item.id)
  if (!note) {
    await pool.deleteIfExists(ctx, item)
    return null
  }
  if (!isDrawable(note)) {
    await syncPool(ctx, note)
    return null
  }
  if (note.visitorId === rules.visitorId || note._id === rules.avoid) {
    return null
  }
  const drawn = await ctx.db
    .query('draws')
    .withIndex('by_visitor_note', (q) =>
      q
        .eq('visitorId', rules.visitorId)
        .eq('note', note._id)
        .eq('round', rules.round),
    )
    .first()
  if (drawn) return null
  if (!rules.downvoted && (await voteOf(ctx, rules.visitorId, note._id)) < 0) {
    return null
  }
  return note
}

function voteRow(ctx: QueryCtx, visitorId: string, note: Id<'notes'>) {
  return ctx.db
    .query('votes')
    .withIndex('by_visitor_note', (q) =>
      q.eq('visitorId', visitorId).eq('note', note),
    )
    .unique()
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
    const id = await ctx.db.insert('notes', { text, views: 0, score: 0 })
    const note = await ctx.db.get(id)
    if (note) await syncPool(ctx, note)
  }
}

/**
 * Adds notes from before the pool to it, a batch at a time. Once every note
 * has been added, this is a single index lookup.
 */
async function backfillPool(ctx: MutationCtx) {
  const older = await ctx.db
    .query('notes')
    .withIndex('by_pool', (q) => q.eq('inPool', undefined))
    .take(BACKFILL)
  for (const note of older) await syncPool(ctx, note)
}
