import { HOUR, RateLimiter, calculateRateLimit } from '@convex-dev/rate-limiter'
import type { RateLimitConfig } from '@convex-dev/rate-limiter'

import { components } from './_generated/api'
import type { QueryCtx } from './_generated/server'
import { DAY, GIFTS_PER_DAY, NOTES_PER_DAY, windowStart } from './daily'

/**
 * Every rate limit. A limited call throws the rate limiter's own typed error,
 * `ConvexError({ kind: 'RateLimited', name, retryAfter })`, and the page tells
 * the visitor when to try again. Throwing undoes the whole call, so a call
 * stopped by one bucket uses nothing up from the others.
 *
 * Per session (keyed on the visitor, see users.ts):
 * - `draw_session`: gifts opened, GIFTS_PER_DAY a day.
 * - `submit_session`: notes sent, NOTES_PER_DAY a day.
 * - `report_session`: notes reported, 5 a day (see gifts.ts `report`).
 *
 * Those two daily ones are fixed windows of a day that start at the visitor's
 * local midnight, so they reset then; their config is built per call by
 * `dailyLimit`. The rate limiter keeps the window it started with for each
 * visitor, so a changed clock later can't move it.
 *
 * Per IP address (keyed on its hash, see auth.ts):
 * - `session_create_ip`: new sessions, 50 a day. Everyone on one network
 *   shares it, at work, at school or on a phone carrier, so it's high enough
 *   for them, and still keeps one machine from using up `session_create`
 *   for everyone.
 *
 * For everyone together:
 * - `submit_global`: notes sent by anyone, about 60 an hour, so a flood
 *   from many sessions still runs dry.
 * - `session_create`: new sessions, about 300 an hour, against farming
 *   sessions to get around the per-session limits.
 * - `ai_check_global` and `ai_check_global_daily`: AI checks of new notes
 *   (see noteCheck.ts), about 200 an hour and at most 2,000 a day.
 */
export const rateLimiter = new RateLimiter(components.rateLimiter, {
  submit_global: { kind: 'token bucket', rate: 60, period: HOUR },
  session_create: { kind: 'token bucket', rate: 300, period: HOUR },
  session_create_ip: { kind: 'token bucket', rate: 50, period: DAY },
  ai_check_global: { kind: 'token bucket', rate: 200, period: HOUR },
  ai_check_global_daily: { kind: 'fixed window', rate: 2000, period: DAY },
  report_session: { kind: 'token bucket', rate: 5, period: DAY },
})

export type DailyLimit = 'draw_session' | 'submit_session'

const PER_DAY: Record<DailyLimit, number> = {
  draw_session: GIFTS_PER_DAY,
  submit_session: NOTES_PER_DAY,
}

/** The rate limit for `name`, with days starting at `localMidnight`. */
export function dailyLimit(
  name: DailyLimit,
  localMidnight: number,
): RateLimitConfig {
  return {
    kind: 'fixed window',
    rate: PER_DAY[name],
    period: DAY,
    start: windowStart(localMidnight, Date.now()),
  }
}

/**
 * How many the visitor has left today, and, when none, how long until the
 * next one, in milliseconds. Doesn't use any up.
 */
export async function left(
  ctx: QueryCtx,
  name: DailyLimit,
  visitorId: string,
  localMidnight: number,
) {
  const config = dailyLimit(name, localMidnight)
  const saved = await rateLimiter.getValue(ctx, name, {
    key: visitorId,
    config,
  })
  const now = Date.now()
  const count = Math.max(
    0,
    Math.floor(calculateRateLimit(saved, config, now).value),
  )
  const wait =
    count > 0 ? 0 : (calculateRateLimit(saved, config, now, 1).retryAfter ?? 0)
  return { count, wait: Math.max(0, Math.ceil(wait)) }
}
