import { ConvexError, v } from 'convex/values'
import type { Infer } from 'convex/values'

import { internalMutation, mutation } from './_generated/server'
import type { Id } from './_generated/dataModel'
import { messages, NOTE_MAX_LENGTH } from './messages'
import type { deckEntry } from './schema'

type Entry = Infer<typeof deckEntry>

/**
 * Hands a visitor the next gift from their own shuffled deck of every image,
 * saying and note from other visitors. Nothing repeats until they've seen
 * everything; then the deck is reshuffled. Gifts added since the deck was
 * dealt go in at random places among the ones still to come.
 */
export const openNext = mutation({
  args: { visitorId: v.string() },
  returns: v.union(
    // A note from another visitor is a message with `fromVisitor`, so pages
    // that only know sayings still show it as one.
    v.object({
      kind: v.literal('message'),
      text: v.string(),
      fromVisitor: v.optional(v.boolean()),
    }),
    v.object({ kind: v.literal('image'), url: v.string(), alt: v.string() }),
  ),
  handler: async (ctx, { visitorId }) => {
    checkVisitorId(visitorId)

    // Images whose file is gone are left out of the pool.
    const images = new Map<Id<'images'>, { url: string; alt: string }>()
    for (const image of await ctx.db.query('images').collect()) {
      const url = await ctx.storage.getUrl(image.storageId)
      if (url) images.set(image._id, { url, alt: image.alt })
    }
    // Notes from everyone else: nobody gets their own.
    const notes = new Map<Id<'notes'>, string>()
    for (const note of await ctx.db.query('notes').collect()) {
      if (note.visitorId !== visitorId) notes.set(note._id, note.text)
    }
    const pool: Array<Entry> = [
      ...[...images.keys()].map((image) => ({ image })),
      ...messages.map((message) => ({ message })),
      ...[...notes.keys()].map((note) => ({ note })),
    ]
    const inPool = new Set(pool.map(keyOf))

    const deck = await ctx.db
      .query('decks')
      .withIndex('by_visitor', (q) => q.eq('visitorId', visitorId))
      .unique()
    let upcoming = (deck?.upcoming ?? []).filter((e) => inPool.has(keyOf(e)))
    let seen = (deck?.seen ?? []).filter((e) => inPool.has(keyOf(e)))

    // Gifts this deck has never had go in at random places among those still
    // to come. For a new visitor, that deals the whole pool in random order.
    const known = new Set([...upcoming, ...seen].map(keyOf))
    for (const entry of pool.filter((e) => !known.has(keyOf(e)))) {
      const at = Math.floor(Math.random() * (upcoming.length + 1))
      upcoming.splice(at, 0, entry)
    }

    // Seen everything: a new round, which doesn't start with the last gift.
    if (upcoming.length === 0) {
      const last = seen.at(-1)
      upcoming = shuffle(pool)
      if (last && upcoming.length > 1 && keyOf(upcoming[0]) === keyOf(last)) {
        const swap = 1 + Math.floor(Math.random() * (upcoming.length - 1))
        ;[upcoming[0], upcoming[swap]] = [upcoming[swap], upcoming[0]]
      }
      seen = []
    }

    const next = upcoming.shift()
    if (!next) throw new Error('The gift pool is empty')
    seen = [...seen, next]
    if (deck) await ctx.db.patch(deck._id, { upcoming, seen })
    else await ctx.db.insert('decks', { visitorId, upcoming, seen })

    if ('message' in next)
      return { kind: 'message' as const, text: next.message }
    if ('note' in next) {
      const text = notes.get(next.note)
      if (text === undefined) throw new Error('Picked a note not in the pool')
      return { kind: 'message' as const, text, fromVisitor: true }
    }
    const image = images.get(next.image)
    if (!image) throw new Error('Picked an image that is not in the pool')
    return { kind: 'image' as const, ...image }
  },
})

/**
 * Saves a note a visitor wrote for someone else. It goes straight into every
 * other visitor's deck, at a random place among the gifts they haven't opened.
 */
export const submitNote = mutation({
  args: { visitorId: v.string(), text: v.string() },
  returns: v.null(),
  handler: async (ctx, { visitorId, text }) => {
    checkVisitorId(visitorId)
    const trimmed = text.trim()
    if (trimmed.length === 0) throw new ConvexError('The note is empty')
    if (trimmed.length > NOTE_MAX_LENGTH) {
      throw new ConvexError(`Notes can be up to ${NOTE_MAX_LENGTH} characters`)
    }
    await ctx.db.insert('notes', { text: trimmed, visitorId })
    return null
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

function checkVisitorId(visitorId: string) {
  if (visitorId.length === 0 || visitorId.length > 64) {
    throw new ConvexError('Invalid visitor ID')
  }
}

function keyOf(entry: Entry) {
  if ('image' in entry) return entry.image
  if ('note' in entry) return entry.note
  return `message:${entry.message}`
}

function shuffle<T>(items: Array<T>): Array<T> {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
