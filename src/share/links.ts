export const SHARE_TEXT = 'A stranger left me a note for Christmas'

/** A note's page, by its slug (see convex/lib/slugs.ts), never its ID. */
export function shareUrl(origin: string, slug: string) {
  return `${origin}/n/${slug}`
}

export function shareLinks(url: string) {
  return {
    x: `https://x.com/intent/tweet?${new URLSearchParams({ text: SHARE_TEXT, url })}`,
    reddit: `https://www.reddit.com/submit?${new URLSearchParams({ url, title: SHARE_TEXT })}`,
  }
}
