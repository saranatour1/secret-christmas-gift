// Daily limits, shared by the backend and the page. The backend enforces them
// with the rate limiter component: see limits.ts.

/** Gifts each visitor can open per day. */
export const GIFTS_PER_DAY = 3
/** Notes each visitor can send per day. */
export const NOTES_PER_DAY = 3
/** The longest note, in characters. */
export const NOTE_MAX_LENGTH = 280

/** One day, in milliseconds. */
export const DAY = 24 * 60 * 60 * 1000

/**
 * When a visitor's days start: their local midnight today, as their browser
 * reports it. A value that can't be today's midnight falls back to midnight
 * UTC.
 */
export function windowStart(localMidnight: number, now: number) {
  const plausible =
    Number.isFinite(localMidnight) &&
    localMidnight <= now &&
    now - localMidnight < DAY
  return plausible ? localMidnight : now - (now % DAY)
}
