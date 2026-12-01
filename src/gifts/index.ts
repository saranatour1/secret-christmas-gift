import { ConvexHttpClient } from 'convex/browser'
import type { FunctionReturnType } from 'convex/server'

import { api } from '../../convex/_generated/api'
import { messages } from '../../convex/messages'

export type Gift = FunctionReturnType<typeof api.gifts.openNext>

const VISITOR_KEY = 'secret-gift-visitor'

/** Takes the next gift from this visitor's own deck, kept in Convex. */
export async function openGift(): Promise<Gift> {
  const client = convex()
  if (!client) return randomMessage()
  try {
    return await client.mutation(api.gifts.openNext, { visitorId: visitorId() })
  } catch {
    return randomMessage()
  }
}

/** Saves a note for other visitors to open. Throws if it can't be sent. */
export async function sendNote(text: string) {
  const client = convex()
  if (!client) throw new Error('Convex is not configured')
  await client.mutation(api.gifts.submitNote, { visitorId: visitorId(), text })
}

function convex() {
  const url = import.meta.env.VITE_CONVEX_URL as string | undefined
  return url ? new ConvexHttpClient(url) : undefined
}

/** When Convex can't be reached, a random saying, so nobody leaves empty-handed. */
function randomMessage(): Gift {
  const text = messages[Math.floor(Math.random() * messages.length)]
  return { kind: 'message', text }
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
