import { GiftTag } from '../GiftTag'
import { Present } from '../Present'
import { Button } from '../ui/Button'
import type { GiftFlow } from '../useGiftFlow'
import { NETWORK_LIMIT, leftToday, waitFor } from './words'

/** The wrapped present with today's count tied on, and the card under it. */
export function WrappedScreen({ flow }: { flow: GiftFlow }) {
  const { state, heading } = flow
  const problem = state.openProblem
  return (
    <>
      <div className="relative self-center">
        <Present
          opening={state.screen === 'opening'}
          onOpen={flow.open}
          onOpened={flow.opened}
        />
        <GiftTag
          live
          className="pointer-events-none absolute top-[42%] left-[62%] rotate-[9deg] max-[359px]:left-[54%]"
        >
          {leftToday(state)}
        </GiftTag>
      </div>
      <section className="card flex items-center justify-between gap-3.5 py-[18px] pr-[18px] pl-5">
        <div className="min-w-0">
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-[19px] leading-[26px] font-extrabold outline-none"
          >
            Someone left you a gift.
          </h1>
          <p
            aria-live="polite"
            className="mt-1 text-[15px] leading-[22px] text-muted"
          >
            {problem?.kind === 'error'
              ? "Couldn't open it just now. Try again in a moment."
              : problem?.kind === 'busy'
                ? `Lots of gifts are being opened right now. Try again in ${waitFor(problem.retryAt - Date.now())}.`
                : problem?.kind === 'network'
                  ? `${NETWORK_LIMIT} Try again in ${waitFor(problem.retryAt - Date.now())}.`
                  : 'Tap the box to open it.'}
          </p>
        </div>
        <Button onClick={flow.startWriting}>Write a note</Button>
      </section>
    </>
  )
}
