import { GIFTS_PER_DAY } from '../../../convex/lib/daily'
import { Button } from '../ui/Button'
import type { GiftFlow } from '../useGiftFlow'
import { Message } from './Message'
import { waitFor } from './words'

/** No gifts left today: when the next one is ready, and writing instead. */
export function LimitScreen({ flow }: { flow: GiftFlow }) {
  const { nextGiftAt } = flow.state.counts
  return (
    <Message
      heading={flow.heading}
      title="That's all for today."
      body={
        <>
          You've opened all {GIFTS_PER_DAY}. Your next gift is ready{' '}
          {nextGiftAt === undefined ? (
            'after midnight'
          ) : (
            <>
              in{' '}
              <strong className="text-ink">
                {waitFor(nextGiftAt - flow.now)}
              </strong>
            </>
          )}
          .
        </>
      }
    >
      <Button variant="primary" grow onClick={flow.startWriting}>
        Write a note
      </Button>
    </Message>
  )
}
