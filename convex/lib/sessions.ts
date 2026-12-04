import { ConvexError } from 'convex/values'
import { getAuthUserId } from '@convex-dev/auth/server'

import { components } from '../_generated/api'
import type { QueryCtx } from '../_generated/server'

/** How long a session lasts at most, in seconds. */
export const SESSION_MAX_LIFETIME = 30 * 24 * 60 * 60
/** How long a session lasts without being refreshed, in seconds. */
export const SESSION_IDLE_TIMEOUT = 7 * 24 * 60 * 60
/**
 * How long an access token lasts, in seconds: an hour, the most Convex signs.
 * A short one would only cost refreshes, because every call already checks
 * the session behind its token (see `visitorOf` below), so a session
 * that ended is refused at once, whatever its token says.
 */
export const ACCESS_TOKEN_TTL = 60 * 60

/**
 * Whether a session is still live: neither past its max lifetime nor left
 * unrefreshed too long. Convex Auth stops refreshing such a session, but its
 * last access token lasts up to ACCESS_TOKEN_TTL more; checking here refuses
 * it right away.
 */
export function isLive(
  session: { creationTime: number; lastRefreshedAt: number },
  now: number,
) {
  return (
    session.creationTime + SESSION_MAX_LIFETIME * 1000 > now &&
    session.lastRefreshedAt + SESSION_IDLE_TIMEOUT * 1000 > now
  )
}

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
