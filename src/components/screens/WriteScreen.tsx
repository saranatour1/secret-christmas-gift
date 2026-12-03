import { NOTE_MAX_LENGTH } from '../../../convex/lib/daily'
import { Button } from '../ui/Button'
import { NoteField } from '../ui/NoteField'
import type { GiftFlow } from '../useGiftFlow'
import { Message } from './Message'
import { HINTS, waitFor } from './words'

/**
 * Writing a note. What's wrong with the note itself shows on the field;
 * problems sending, like being busy, show below it.
 */
export function WriteScreen({ flow }: { flow: GiftFlow }) {
  const { state, heading } = flow
  if (state.counts.notesLeft === 0) {
    return (
      <Message
        heading={heading}
        title="No notes left today"
        body="You can write more after midnight."
      >
        <Button grow onClick={flow.goBack}>
          Back
        </Button>
      </Message>
    )
  }

  const problem = state.sendProblem
  const onTheNote =
    problem && !('retryAt' in problem) && problem.reason !== 'offline'
  const hint =
    !problem || onTheNote
      ? ''
      : 'retryAt' in problem
        ? `${HINTS[problem.reason]} Try again in ${waitFor(problem.retryAt - Date.now())}.`
        : HINTS[problem.reason]

  return (
    <section className="card rise p-[18px]">
      <h2
        ref={heading}
        tabIndex={-1}
        className="text-[19px] leading-[26px] font-extrabold outline-none"
      >
        Write a note
      </h2>
      <p className="mt-1 text-[15px] leading-[22px] text-muted">
        It goes to someone at random. No names, ever. Notes people vote up can
        be shared publicly, on X or Reddit.
      </p>
      <NoteField
        value={state.draft}
        max={NOTE_MAX_LENGTH}
        error={onTheNote ? HINTS[problem.reason] : undefined}
        onValueChange={flow.setDraft}
      />
      <p
        aria-live="polite"
        className="mt-2 text-[13px] leading-[18px] text-muted empty:mt-0"
      >
        {hint}
      </p>
      <div className="mt-4 flex gap-2.5">
        <Button grow onClick={flow.goBack}>
          Cancel
        </Button>
        <Button
          variant="primary"
          grow
          onClick={flow.send}
          pendingAnnouncement="Sending your note"
        >
          <span data-show="idle">Send</span>
          <span data-show="pending">Sending…</span>
        </Button>
      </div>
    </section>
  )
}
