// What happens to a sent note: read by the AI check, then sent or not.
import { Button } from '../ui/Button'
import type { GiftFlow } from '../useGiftFlow'
import { Message } from './Message'
import { REJECTED } from './words'

export function CheckingScreen({ flow }: { flow: GiftFlow }) {
  return (
    <Message
      heading={flow.heading}
      title="Reading your note…"
      body="Every note is read before it goes to someone. This takes a few seconds."
      busy
    />
  )
}

export function SentScreen({ flow }: { flow: GiftFlow }) {
  const { state } = flow
  return (
    <Message
      heading={flow.heading}
      title="Sent."
      body={
        state.reviewed
          ? 'Someone will open it soon.'
          : 'A person will read it first, then it goes to someone.'
      }
    >
      <AfterSending flow={flow} />
    </Message>
  )
}

export function RejectedScreen({ flow }: { flow: GiftFlow }) {
  const { state } = flow
  return (
    <Message
      heading={flow.heading}
      title="This one can’t go out."
      body={
        <>
          {state.reasons.map((r) => REJECTED[r]).join(' ')} Notes here are for
          cheering up a stranger.
        </>
      }
    >
      <AfterSending flow={flow} />
    </Message>
  )
}

/** Write another, while there are notes left today, or go back. */
function AfterSending({ flow }: { flow: GiftFlow }) {
  return (
    <>
      {flow.state.counts.notesLeft > 0 && (
        <Button grow onClick={flow.startWriting}>
          Write another
        </Button>
      )}
      <Button variant="primary" grow onClick={flow.goBack}>
        Back
      </Button>
    </>
  )
}
