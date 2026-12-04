// Choosing a visitor's next note. Gift opens read a small random sample of
// the notes (see `sampleNotes` in model/gifts.ts) and pick from it here, so
// the cost of opening a gift doesn't grow with the number of notes.

/** How many of their latest notes a visitor's deck remembers. */
export const RECENT_MAX = 100

/**
 * Picks the next note from `eligible`: one that isn't among the visitor's
 * `recent` notes. When every eligible note is recent, they've had them all,
 * so a new round starts, and it doesn't start with the last note they got.
 * Returns the note and the updated recent list, or undefined if there's
 * nothing to pick.
 */
export function choose<T extends { _id: string }>(
  eligible: Array<T>,
  recent: Array<string>,
  random: () => number = Math.random,
): { note: T; recent: Array<string> } | undefined {
  if (eligible.length === 0) return undefined
  let pool = eligible.filter((n) => !recent.includes(n._id))
  let history = recent
  if (pool.length === 0) {
    const last = recent.at(-1)
    const others = eligible.filter((n) => n._id !== last)
    pool = others.length > 0 ? others : eligible
    history = last === undefined ? [] : [last]
  }
  const note = pool[Math.floor(random() * pool.length)]
  return { note, recent: [...history, note._id].slice(-RECENT_MAX) }
}
