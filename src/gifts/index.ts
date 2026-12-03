import { ConvexHttpClient } from 'convex/browser'
import { isRateLimitError } from '@convex-dev/rate-limiter'

import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { GIFTS_PER_DAY, NOTES_PER_DAY } from '../../convex/daily'
import { messages } from '../../convex/messages'
import type { ReportReason } from '../../convex/moderation'
import type { Reason } from '../../convex/verdict'
import { asVisitor } from '../session/client'

/**
 * An opened note. Without Convex it has no `id` or `slug`, so it can't be
 * voted on or shared.
 */
export type Note = {
  id?: Id<'notes'>
  /** Where it's shared: /n/<slug>. */
  slug?: string
  text: string
  views?: number
  score: number
  myVote: number
}

/**
 * `nextGiftAt` is when the next gift is ready, when none are left today.
 * `busy` means too many people are starting sessions right now, and
 * `network` that the visitor's network started all the sessions it can
 * today; both last until `retryAt`. `error` means Convex couldn't open one.
 * None of them used one up.
 */
export type Opened =
  | { kind: 'note'; note: Note; giftsLeft: number; nextGiftAt?: number }
  | { kind: 'limit'; nextGiftAt: number }
  | { kind: 'busy'; retryAt: number }
  | { kind: 'network'; retryAt: number }
  | { kind: 'error' }

export type Today = {
  giftsLeft: number
  notesLeft: number
  nextGiftAt?: number
}

/**
 * A note that was sent is pending until the AI check reads it. A note that
 * reads as its writer struggling isn't sent: it comes back with a kind note.
 * `limit` is the visitor's daily limit, `busy` the limit on everyone's notes
 * together, on AI checks, or on new sessions, and `network` the limit on new
 * sessions from the visitor's network; each says when to try again.
 */
export type Sent =
  | { ok: true; status: 'pending'; noteId: Id<'notes'>; notesLeft: number }
  | { ok: true; status: 'distress'; comfort: string; notesLeft: number }
  | { ok: false; reason: 'limit' | 'busy' | 'network'; retryAt: number }
  | {
      ok: false
      reason: 'empty' | 'too-long' | 'link' | 'offline'
      notesLeft?: number
    }

let client: ConvexHttpClient | null | undefined

function convex() {
  if (client === undefined) {
    const url = import.meta.env.VITE_CONVEX_URL as string | undefined
    client = url ? new ConvexHttpClient(url) : null
  }
  return client
}

/** The visitor's local midnight today, when their days start. */
function visitor() {
  return { localMidnight: new Date().setHours(0, 0, 0, 0) }
}

/** Runs `call` with the visitor's session: see session/client.ts. */
function asThem<T>(c: ConvexHttpClient, call: () => Promise<T>) {
  return asVisitor((token) => c.setAuth(token), call)
}

/** A wait in milliseconds as the time it ends, or undefined for no wait. */
function readyAt(wait: number) {
  return wait > 0 ? Date.now() + wait : undefined
}

/** Gifts and notes left today. Without Convex, there are no limits to show. */
export async function today(): Promise<Today> {
  const c = convex()
  if (!c) return { giftsLeft: GIFTS_PER_DAY, notesLeft: NOTES_PER_DAY }
  try {
    const { giftsLeft, notesLeft, nextGiftIn } = await asThem(c, () =>
      c.query(api.gifts.today, visitor()),
    )
    return { giftsLeft, notesLeft, nextGiftAt: readyAt(nextGiftIn) }
  } catch {
    return { giftsLeft: GIFTS_PER_DAY, notesLeft: NOTES_PER_DAY }
  }
}

/**
 * Opens the visitor's next gift, kept in Convex. Only a page without Convex
 * gets a random saying: when Convex fails, the daily limit still applies, so
 * the page says so instead of handing out sayings.
 */
export async function openGift(): Promise<Opened> {
  const c = convex()
  if (!c) return randomSaying()
  try {
    const opened = await asThem(c, () =>
      c.mutation(api.gifts.openNext, visitor()),
    )
    const { id, slug, text, views, score, myVote, giftsLeft, nextGiftIn } =
      opened
    return {
      kind: 'note',
      note: { id, slug, text, views, score, myVote },
      giftsLeft,
      nextGiftAt: readyAt(nextGiftIn),
    }
  } catch (error) {
    if (!isRateLimitError(error)) return { kind: 'error' }
    const retryAt = Date.now() + error.data.retryAfter
    if (error.data.name === 'draw_session') {
      return { kind: 'limit', nextGiftAt: retryAt }
    }
    return { kind: fromNetwork(error.data.name) ? 'network' : 'busy', retryAt }
  }
}

/** Whether a rate limit is the one on new sessions from one network. */
function fromNetwork(name: string) {
  return name === 'session_create_ip'
}

/** Adds an anonymous note to the pool. */
export async function writeNote(text: string): Promise<Sent> {
  const c = convex()
  if (!c) return { ok: false, reason: 'offline' }
  try {
    return await asThem(c, () =>
      c.mutation(api.gifts.writeNote, { ...visitor(), text }),
    )
  } catch (error) {
    if (!isRateLimitError(error)) return { ok: false, reason: 'offline' }
    const retryAt = Date.now() + error.data.retryAfter
    const reason =
      error.data.name === 'submit_session'
        ? 'limit'
        : fromNetwork(error.data.name)
          ? 'network'
          : 'busy'
    return { ok: false, reason, retryAt }
  }
}

/** What the AI check made of the visitor's note, so far. */
export type Checked =
  | { status: 'pending' | 'approved' | 'needs_review' }
  | { status: 'rejected'; reasons: Array<Reason> }
  | { status: 'distress'; comfort: string }

/** Asks once where the visitor's note is. Pending when Convex can't say. */
export async function checkNote(noteId: Id<'notes'>): Promise<Checked> {
  const c = convex()
  if (!c) return { status: 'pending' }
  try {
    return await asThem(c, () => c.query(api.noteCheck.status, { noteId }))
  } catch {
    return { status: 'pending' }
  }
}

/** Sets the visitor's vote on a note: 1 up, -1 down, 0 to take it back. */
export function vote(noteId: Id<'notes'>, value: 1 | 0 | -1) {
  const c = convex()
  if (!c) return Promise.reject(new Error('Convex is not configured'))
  return asThem(c, () => c.mutation(api.gifts.vote, { noteId, value }))
}

/**
 * Reports a note the visitor opened, with why. A `retryAt` means they've
 * reported all they can today, or, with `network`, that their network
 * started all the sessions it can today.
 */
export async function report(
  noteId: Id<'notes'>,
  reason: ReportReason,
): Promise<{ ok: true } | { ok: false; retryAt?: number; network?: boolean }> {
  const c = convex()
  if (!c) return { ok: false }
  try {
    await asThem(c, () => c.mutation(api.gifts.report, { noteId, reason }))
    return { ok: true }
  } catch (error) {
    if (!isRateLimitError(error)) return { ok: false }
    return {
      ok: false,
      retryAt: Date.now() + error.data.retryAfter,
      network: fromNetwork(error.data.name),
    }
  }
}

/** Without Convex, a random saying, so nobody leaves empty-handed. */
function randomSaying(): Opened {
  const text = messages[Math.floor(Math.random() * messages.length)]
  return {
    kind: 'note',
    note: { text, score: 0, myVote: 0 },
    giftsLeft: GIFTS_PER_DAY,
  }
}

/** The text of the note shared at /n/<slug>, or null when there's none. */
export async function sharedNote(slug: string) {
  const url = import.meta.env.VITE_CONVEX_URL as string | undefined
  if (!url) return null
  try {
    const note = await new ConvexHttpClient(url).query(api.gifts.shared, {
      slug,
    })
    return note?.text ?? null
  } catch {
    return null
  }
}
