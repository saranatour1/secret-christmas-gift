/** A visitor's deck after dealing a card. */
export type Dealt<T> = { next: T; upcoming: Array<T>; seen: Array<T> }

/**
 * Deals the next card from a visitor's own deck. Nothing repeats until every
 * card in the pool has been dealt; then the deck is reshuffled, and the new
 * round doesn't start with the last card dealt. Cards no longer in the pool
 * are dropped, and cards new to this deck go in at random places among those
 * still to come. Undefined when the pool is empty.
 */
export function deal<T>(
  deck: { upcoming: Array<T>; seen: Array<T> },
  pool: Array<T>,
  keyOf: (card: T) => string,
  random: () => number = Math.random,
): Dealt<T> | undefined {
  const inPool = new Set(pool.map(keyOf))
  let upcoming = deck.upcoming.filter((c) => inPool.has(keyOf(c)))
  let seen = deck.seen.filter((c) => inPool.has(keyOf(c)))

  // Cards this deck has never had go in at random places among those still
  // to come. For a new visitor, that deals the whole pool in random order.
  const known = new Set([...upcoming, ...seen].map(keyOf))
  for (const card of pool.filter((c) => !known.has(keyOf(c)))) {
    const at = Math.floor(random() * (upcoming.length + 1))
    upcoming.splice(at, 0, card)
  }

  // Seen everything: a new round, which doesn't start with the last card.
  if (upcoming.length === 0) {
    const last = seen.at(-1)
    upcoming = shuffle(pool, random)
    if (last && upcoming.length > 1 && keyOf(upcoming[0]) === keyOf(last)) {
      const swap = 1 + Math.floor(random() * (upcoming.length - 1))
      ;[upcoming[0], upcoming[swap]] = [upcoming[swap], upcoming[0]]
    }
    seen = []
  }

  const next = upcoming.shift()
  if (next === undefined) return undefined
  return { next, upcoming, seen: [...seen, next] }
}

function shuffle<T>(items: Array<T>, random: () => number): Array<T> {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
