/** Gifts each visitor can open per day. */
export const GIFTS_PER_DAY = 3
/** Notes each visitor can send per day. */
export const NOTES_PER_DAY = 3
/** The longest note, in characters. */
export const NOTE_MAX_LENGTH = 200

/** What a visitor has used today, in their own time zone. */
export type Usage = { day: string; opened: number; sent: number }

/** Whether `timeZone` is an IANA time zone this runtime knows. */
export function isTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return true
  } catch {
    return false
  }
}

/** The calendar date at `now` in `timeZone`, as YYYY-MM-DD. */
export function dayIn(timeZone: string, now: number) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: isTimeZone(timeZone) ? timeZone : 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

/**
 * Today's usage: the saved counts if they're from today, else a fresh day.
 * Counts reset at the visitor's local midnight.
 */
export function usageOn(
  saved: Partial<Usage> | null | undefined,
  today: string,
): Usage {
  if (saved?.day !== today) return { day: today, opened: 0, sent: 0 }
  return { day: today, opened: saved.opened ?? 0, sent: saved.sent ?? 0 }
}
