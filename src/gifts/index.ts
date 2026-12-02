import { ConvexHttpClient } from 'convex/browser'

import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { GIFTS_PER_DAY, NOTES_PER_DAY } from '../../convex/daily'
import { messages } from '../../convex/messages'

/** An opened note. Without Convex it has no `id`, so it can't be voted on. */
export type Note = {
  id?: Id<'notes'>
  text: string
  views?: number
  score: number
  myVote: number
}

export type Opened =
  | { kind: 'note'; note: Note; giftsLeft: number }
  | { kind: 'limit' }

export type Today = { giftsLeft: number; notesLeft: number }

export type Sent =
  | { ok: true; notesLeft: number }
  | {
      ok: false
      reason: 'limit' | 'empty' | 'too-long' | 'offline'
      notesLeft?: number
    }

const VISITOR_KEY = 'secret-gift-visitor'

let client: ConvexHttpClient | null | undefined

function convex() {
  if (client === undefined) {
    const url = import.meta.env.VITE_CONVEX_URL as string | undefined
    client = url ? new ConvexHttpClient(url) : null
  }
  return client
}

function visitor() {
  return {
    visitorId: visitorId(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
}

/** Gifts and notes left today. Without Convex, there are no limits to show. */
export async function today(): Promise<Today> {
  const c = convex()
  if (!c) return { giftsLeft: GIFTS_PER_DAY, notesLeft: NOTES_PER_DAY }
  try {
    return await c.query(api.gifts.today, visitor())
  } catch {
    return { giftsLeft: GIFTS_PER_DAY, notesLeft: NOTES_PER_DAY }
  }
}

/** Opens the visitor's next gift, kept in Convex. */
export async function openGift(): Promise<Opened> {
  const c = convex()
  if (!c) return randomSaying()
  try {
    const opened = await c.mutation(api.gifts.openNext, visitor())
    if (opened.kind === 'limit') return opened
    const { id, text, views, score, myVote, giftsLeft } = opened
    return { kind: 'note', note: { id, text, views, score, myVote }, giftsLeft }
  } catch {
    return randomSaying()
  }
}

/** Adds an anonymous note to the pool. */
export async function writeNote(text: string): Promise<Sent> {
  const c = convex()
  if (!c) return { ok: false, reason: 'offline' }
  try {
    return await c.mutation(api.gifts.writeNote, { ...visitor(), text })
  } catch {
    return { ok: false, reason: 'offline' }
  }
}

/** Sets the visitor's vote on a note: 1 up, -1 down, 0 to take it back. */
export function vote(noteId: Id<'notes'>, value: 1 | 0 | -1) {
  const c = convex()
  if (!c) return Promise.reject(new Error('Convex is not configured'))
  return c.mutation(api.gifts.vote, { visitorId: visitorId(), noteId, value })
}

/** When Convex can't be reached, a random saying, so nobody leaves empty-handed. */
function randomSaying(): Opened {
  const text = messages[Math.floor(Math.random() * messages.length)]
  return {
    kind: 'note',
    note: { text, score: 0, myVote: 0 },
    giftsLeft: GIFTS_PER_DAY,
  }
}

/** A random ID kept in this browser, so the visitor keeps their own deck. */
function visitorId() {
  try {
    const saved = localStorage.getItem(VISITOR_KEY)
    if (saved) return saved
    const id = crypto.randomUUID()
    localStorage.setItem(VISITOR_KEY, id)
    return id
  } catch {
    // Storage is blocked: a fresh deck, so a random gift.
    return crypto.randomUUID()
  }
}
