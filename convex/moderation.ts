// What keeps unkind notes out of people's gifts. Notes are anonymous and go
// straight into strangers' decks, so moderation is done by the people who
// receive them: a note voted down far enough stops being given out.

/** A note stops being given out once its score reaches this. */
export const HIDE_AT_SCORE = -3

/** A note as the dealer sees it. */
export type DealableNote = {
  _id: string
  /** The writer's browser ID. The built-in sayings have none. */
  visitorId?: string
  score?: number
  /** The AI check's verdict: see noteCheck.ts. */
  status?: string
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
 * The notes `visitorId` can be given. Never their own, never a written note
 * the AI check hasn't approved, never one the community has voted down to `HIDE_AT_SCORE` (the built-in sayings are
 * exempt, so there's always something to give), and never one they voted
 * down themselves, unless that would leave nothing at all.
 */
export function dealableFor<N extends DealableNote>(
  notes: Array<N>,
  visitorId: string,
  votes: Partial<Record<string, number>> = {},
): Array<N> {
  const allowed = notes.filter(
    (n) =>
      n.visitorId !== visitorId &&
      (n.visitorId === undefined ||
        (n.status === 'approved' && (n.score ?? 0) > HIDE_AT_SCORE)),
  )
  const wanted = allowed.filter((n) => votes[n._id] !== -1)
  return wanted.length > 0 ? wanted : allowed
}
