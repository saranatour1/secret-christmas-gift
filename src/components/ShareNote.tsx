import { useState } from 'react'
import { track } from '@databuddy/sdk'

import type { Note } from '../gifts'
import { shareLinks, shareUrl } from '../share/links'
import { Button } from './ui/Button'

export function ShareNote({ note }: { note: Note }) {
  const [copied, setCopied] = useState(false)
  if (!note.slug) return null
  if (note.score <= 0) {
    return note.myVote === 0 ? (
      <p className="mt-2 text-sm leading-5 text-muted">
        Vote it up to share it.
      </p>
    ) : null
  }
  const url = shareUrl(window.location.origin, note.slug)
  const links = shareLinks(url)
  return (
    <div className="mt-3.5">
      <p className="text-sm leading-5 font-bold">Share this note</p>
      <div className="mt-2 flex gap-2">
        <a
          className="btn flex-1 no-underline"
          href={links.x}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Share on X"
          onClick={() => track('note_shared', { platform: 'x' })}
        >
          X
        </a>
        <a
          className="btn flex-1 no-underline"
          href={links.reddit}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Share on Reddit"
          onClick={() => track('note_shared', { platform: 'reddit' })}
        >
          Reddit
        </a>
        <Button
          grow
          onClick={async () => {
            await navigator.clipboard.writeText(url).then(
              () => {
                setCopied(true)
                track('note_shared', { platform: 'link' })
              },
              () => undefined,
            )
          }}
        >
          <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
        </Button>
      </div>
    </div>
  )
}
