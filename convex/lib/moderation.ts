// What keeps unkind notes out of people's gifts. Notes are anonymous and go
// straight into strangers' decks, so the people who receive them have a say:
// a note voted down far enough stops being given out, and so does one
// reported by enough of them, until a person decides (see model/review.ts).
import { v } from 'convex/values'

/** A note stops being given out once its score reaches this. */
export const HIDE_AT_SCORE = -3

/**
 * A written note stops being given out once this many visitors have reported
 * it, until a person approves or rejects it. Fewer reports only put it in the
 * review queue, so one person can't take a note down.
 */
export const PULL_AT_REPORTS = 2

/** Why a reader reported a note. */
export const vReportReason = v.union(
  v.literal('mean'),
  v.literal('personal_details'),
  v.literal('spam'),
  v.literal('other'),
)

export type ReportReason = 'mean' | 'personal_details' | 'spam' | 'other'

/** A note as the dealer sees it. */
export type DealableNote = {
  _id: string
  /** The writer's browser ID. The built-in sayings have none. */
  visitorId?: string
  score?: number
  /** The AI check's verdict: see model/noteCheck.ts. */
  status?: string
  /** How many visitors have reported it since a person last decided on it. */
  reports?: number
}

/**
 * Whether `text` contains a link or a web address. Kind notes don't need
 * them, and links are how notes would be used for spam or phishing.
 */
export function hasLink(text: string) {
  return (
    /(https?:\/\/|www\.)/i.test(text) ||
    /\b[a-z0-9-]+\.(com|net|org|io|co|ly|me|app|dev|xyz|info|biz|link|click|gg|tv|ru|cn)\b/i.test(
      text,
    )
  )
}

/**
 * The notes `visitorId` can be given. Never their own, and never a written
 * note that the AI check hasn't approved, that's been voted down to
 * `HIDE_AT_SCORE`, or that `PULL_AT_REPORTS` visitors have reported (the
 * built-in sayings are exempt, so there's always something to give). Never
 * one they voted down or reported themselves, unless that would leave nothing
 * at all.
 */
export function dealableFor<N extends DealableNote>(
  notes: Array<N>,
  visitorId: string,
  votes: Partial<Record<string, number>> = {},
  reported: Array<string> = [],
): Array<N> {
  const allowed = notes.filter(
    (n) =>
      n.visitorId !== visitorId &&
      (n.visitorId === undefined ||
        (n.status === 'approved' &&
          (n.score ?? 0) > HIDE_AT_SCORE &&
          (n.reports ?? 0) < PULL_AT_REPORTS)),
  )
  const wanted = allowed.filter(
    (n) => votes[n._id] !== -1 && !reported.includes(n._id),
  )
  return wanted.length > 0 ? wanted : allowed
}

export function isShareable(note: DealableNote) {
  return (
    (note.visitorId === undefined || note.status === 'approved') &&
    (note.score ?? 0) > 0 &&
    (note.reports ?? 0) < PULL_AT_REPORTS
  )
}
