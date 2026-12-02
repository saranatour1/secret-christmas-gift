import type { Note } from '../../gifts'
import type { Scene } from '../../gifts/scenes'
import { FrostyWindow } from '../FrostyWindow'
import { GiftTag } from '../GiftTag'
import { Button } from '../ui/Button'
import { IconToggle } from '../ui/IconToggle'
import { ReportMenu } from '../ui/ReportMenu'
import { VoteToggle } from '../ui/VoteToggle'
import type { Vote } from '../ui/VoteToggle'
import { EyeIcon, EyeOffIcon } from '../ui/icons'
import type { GiftFlow } from '../useGiftFlow'
import { count, leftToday } from './words'

/** The opened gift: its note behind frosty glass, votes, and what's next. */
export function RevealedScreen({
  flow,
  note,
  scene,
}: {
  flow: GiftFlow
  note: Note
  scene: Scene
}) {
  const { state, heading } = flow
  return (
    <div className="relative mt-3">
      <GiftTag live className="absolute -top-4 -right-2 z-10 rotate-[6deg]">
        {leftToday(state)}
      </GiftTag>
      <section className="card rise p-[18px]">
        <div className="grid grid-cols-[minmax(0,1fr)_40px] items-center gap-y-3.5">
          <h2
            ref={heading}
            tabIndex={-1}
            className="text-lg leading-[26px] font-extrabold outline-none"
          >
            A note for you{' '}
            <span className="text-sm font-semibold text-muted">
              · {scene.label}
            </span>
          </h2>
          <IconToggle
            label="Show note"
            icon={state.clear ? <EyeOffIcon /> : <EyeIcon />}
            pressed={state.clear}
            onPressedChange={flow.setClear}
          />
          <FrostyWindow
            text={note.text}
            sceneUrl={scene.url}
            clear={state.clear}
          />
        </div>
        <p className="sr-only">{note.text}</p>
        <p className="mt-2.5 text-sm leading-5 text-muted">
          Wipe the frosty window to read it, or press the eye.
        </p>
        {note.id && (
          <div className="mt-3.5 flex items-center justify-between gap-3">
            <VoteToggle
              vote={note.myVote as Vote}
              score={note.score}
              onVote={(next) => void flow.castVote(next)}
            />
            {note.views !== undefined && (
              <GiftTag hole="var(--color-cream)">
                viewed {count.format(note.views)}×
              </GiftTag>
            )}
          </div>
        )}
        <p
          aria-live="polite"
          className="mt-2 text-sm leading-5 text-muted empty:mt-0"
        >
          {note.myVote === -1 ? 'Got it. You won’t get this note again.' : ''}
        </p>
        {note.id && <ReportMenu key={note.id} onReport={flow.sendReport} />}
        <div className="mt-4 flex gap-2.5">
          <Button grow onClick={flow.startWriting}>
            Write a note
          </Button>
          <Button variant="primary" grow onClick={flow.openAnother}>
            Open another
          </Button>
        </div>
      </section>
    </div>
  )
}
