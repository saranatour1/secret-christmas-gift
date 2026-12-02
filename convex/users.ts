import { ConvexError, v } from 'convex/values'
import { getAuthUserId } from '@convex-dev/auth/server'

import { components } from './_generated/api'
import { internalMutation } from './_generated/server'
import type { MutationCtx, QueryCtx } from './_generated/server'
import { isLive } from './sessions'

/**
 * Creates the user behind a new visitor's first session. Their visitor ID,
 * which notes, decks and limits are keyed on, is the user's own ID, except
 * for a visitor from before sessions: their browser's old ID is adopted once,
 * if a deck has it and no user does yet, so they keep their deck, votes and
 * notes.
 */
export const createAnonymous = internalMutation({
  args: {
    method: v.object({
      name: v.literal('anonymous'),
      profile: v.object({
        ipHash: v.optional(v.string()),
        legacyVisitorId: v.optional(v.string()),
      }),
    }),
  },
  returns: v.id('users'),
  handler: async (ctx, { method: { profile } }) => {
    const legacy = await adoptable(ctx, profile.legacyVisitorId)
    const userId = await ctx.db.insert('users', {
      visitorId: legacy ?? '',
      ipHash: profile.ipHash,
    })
    if (!legacy) await ctx.db.patch(userId, { visitorId: userId })
    return userId
  },
})

/**
 * The visitor ID of whoever is calling, from their session. Throws a
 * `NoSession` error without a live one: never signed in, or a session that
 * expired, was revoked, or whose user is gone.
 */
export async function visitorOf(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity()
  const userId = await getAuthUserId(ctx)
  const sessions = userId
    ? await ctx.runQuery(components.auth.public.listSessions, { userId })
    : []
  const session = sessions.find((s) => s.sessionId === identity?.subject)
  const user = session && isLive(session, Date.now()) && userId
  const found = user ? await ctx.db.get(user) : null
  if (!found) throw new ConvexError({ kind: 'NoSession' })
  return found.visitorId
}

/**
 * The user a new session belongs to, when its visitor has been here before:
 * the newest user whose sessions came from the same IP address, so clearing
 * the browser's data doesn't make them someone new. A visitor bringing an old
 * ID from before sessions gets that ID's deck instead, so it isn't lost.
 */
export async function returningUser(
  ctx: MutationCtx,
  {
    ipHash,
    legacyVisitorId,
  }: { ipHash: string | undefined; legacyVisitorId: string | undefined },
) {
  if (!ipHash || (await adoptable(ctx, legacyVisitorId))) return null
  const user = await ctx.db
    .query('users')
    .withIndex('by_ip', (q) => q.eq('ipHash', ipHash))
    .order('desc')
    .first()
  return user?._id ?? null
}

async function adoptable(ctx: MutationCtx, visitorId: string | undefined) {
  if (!visitorId || visitorId.length > 64) return undefined
  if (ctx.db.normalizeId('users', visitorId)) return undefined
  const claimed = await ctx.db
    .query('users')
    .withIndex('by_visitor', (q) => q.eq('visitorId', visitorId))
    .first()
  if (claimed) return undefined
  const deck = await ctx.db
    .query('decks')
    .withIndex('by_visitor', (q) => q.eq('visitorId', visitorId))
    .unique()
  return deck ? visitorId : undefined
}
