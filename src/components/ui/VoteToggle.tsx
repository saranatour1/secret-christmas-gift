import { ToggleGroup } from '@ui-sdk/react/toggle'

import { IconToggle } from './IconToggle'
import { ArrowIcon } from './icons'

export type Vote = 1 | 0 | -1

const signed = new Intl.NumberFormat(undefined, { signDisplay: 'exceptZero' })

/**
 * Up and down votes on a note, with its score between them, unless it's
 * below 0: readers aren't shown that others disliked a note. One tab stop:
 * the arrow keys move between the two. Pressing the pressed one takes the
 * vote back, so `onVote` gets 1, -1 or 0.
 */
export function VoteToggle({
  vote,
  score,
  onVote,
}: {
  vote: Vote
  score: number
  onVote: (vote: Vote) => void
}) {
  const value = vote === 1 ? ['up'] : vote === -1 ? ['down'] : []
  return (
    <ToggleGroup
      aria-label="Rate this note"
      value={value}
      onValueChange={(next) =>
        onVote(next[0] === 'up' ? 1 : next[0] === 'down' ? -1 : 0)
      }
      className="flex items-center gap-1.5"
    >
      <IconToggle value="up" label="Upvote" icon={<ArrowIcon up />} />
      <p
        aria-live="polite"
        className="m-0 min-w-11 text-center text-base leading-5 font-extrabold tabular-nums"
      >
        {score >= 0 && (
          <>
            <span className="sr-only">Score </span>
            {signed.format(score)}
          </>
        )}
      </p>
      <IconToggle value="down" label="Downvote" icon={<ArrowIcon />} />
    </ToggleGroup>
  )
}
