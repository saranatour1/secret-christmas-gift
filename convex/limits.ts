import { RateLimiter, calculateRateLimit } from '@convex-dev/rate-limiter'
import type { RateLimitConfig } from '@convex-dev/rate-limiter'

import { components } from './_generated/api'
import type { QueryCtx } from './_generated/server'
import { DAY, GIFTS_PER_DAY, NOTES_PER_DAY, windowStart } from './daily'

/**
 * The daily limits, per visitor: gifts opened and notes sent. Each is a fixed
 * window of one day. Its start is the visitor's local midnight, so the limit
 * resets then. The rate limiter keeps the window it started with for each
 * visitor, so a changed clock later can't move it.
 */
export const rateLimiter = new RateLimiter(components.rateLimiter)

export type DailyLimit = 'openGift' | 'writeNote'

const PER_DAY: Record<DailyLimit, number> = {
  openGift: GIFTS_PER_DAY,
  writeNote: NOTES_PER_DAY,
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
