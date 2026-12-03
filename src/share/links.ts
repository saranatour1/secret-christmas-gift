export const SHARE_TEXT = 'A stranger left me a note for Christmas'

export function shareUrl(origin: string, noteId: string) {
  return `${origin}/n/${noteId}`
}

export function shareLinks(url: string) {
  return {
    x: `https://x.com/intent/tweet?${new URLSearchParams({ text: SHARE_TEXT, url })}`,
    reddit: `https://www.reddit.com/submit?${new URLSearchParams({ url, title: SHARE_TEXT })}`,
  }
}
