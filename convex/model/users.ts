import { v } from 'convex/values'

import { internalMutation } from '../_generated/server'

/**
 * The user an anonymous sign-in creates (see auth.ts). Its visitor ID is its
 * own `_id`. Who is calling later comes from their session: see `visitorOf`
 * in lib/sessions.ts.
 */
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
