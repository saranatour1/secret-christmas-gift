import type { QueryCtx } from '../_generated/server'

/** What a slug is made of: letters and digits only. */
const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
/** How many characters a slug has: 62^12, about 3 × 10^21, to pick from. */
const LENGTH = 12

/**
 * A slug no other note has, for a note's share page at /n/<slug> and its
 * image card at /og/<slug>. It's random, so a link says nothing about the
 * note's `_id`.
 */
export async function newSlug(ctx: QueryCtx) {
  let slug: string
  do slug = randomSlug()
  while (
    await ctx.db
      .query('notes')
      .withIndex('by_slug', (q) => q.eq('slug', slug))
      .first()
  )
  return slug
}

function randomSlug() {
  return Array.from(
    { length: LENGTH },
    () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)],
  ).join('')
}
