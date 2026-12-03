/** How long a session lasts at most, in seconds. */
export const SESSION_MAX_LIFETIME = 30 * 24 * 60 * 60
/** How long a session lasts without being refreshed, in seconds. */
export const SESSION_IDLE_TIMEOUT = 7 * 24 * 60 * 60
/**
 * How long an access token lasts, in seconds: an hour, the most Convex signs.
 * A short one would only cost refreshes, because every call already checks
 * the session behind its token (see `visitorOf` in users.ts), so a session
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
