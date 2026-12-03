import { describe, expect, it } from 'vite-plus/test'

import { SHARE_TEXT, shareLinks, shareUrl } from './links'

describe('share links', () => {
  const url = shareUrl('https://secrets.428.lol', 'Ab3dEf6hIj9k')

  it('points at the note’s own page', () => {
    expect(url).toBe('https://secrets.428.lol/n/Ab3dEf6hIj9k')
  })

  it('opens a post on X with the text and the link', () => {
    const x = new URL(shareLinks(url).x)
    expect(x.origin + x.pathname).toBe('https://x.com/intent/tweet')
    expect(x.searchParams.get('text')).toBe(SHARE_TEXT)
    expect(x.searchParams.get('url')).toBe(url)
  })

  it('opens a Reddit link post with a title', () => {
    const reddit = new URL(shareLinks(url).reddit)
    expect(reddit.origin + reddit.pathname).toBe(
      'https://www.reddit.com/submit',
    )
    expect(reddit.searchParams.get('url')).toBe(url)
    expect(reddit.searchParams.get('title')).toBe(SHARE_TEXT)
  })
})
