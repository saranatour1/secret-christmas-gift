import { ConvexError, v } from 'convex/values'
import { getAuthUserId } from '@convex-dev/auth/server'

import { components } from './_generated/api'
import { internalMutation } from './_generated/server'
import type { QueryCtx } from './_generated/server'
import { isLive } from './sessions'

export const createAnonymous = internalMutation({
  args: {
    method: v.object({
      name: v.literal('anonymous'),
      profile: v.object({}),
    }),
  },
  returns: v.id('users'),
  handler: async (ctx) => {
    const userId = await ctx.db.insert('users', { visitorId: '' })
    await ctx.db.patch(userId, { visitorId: userId })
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
