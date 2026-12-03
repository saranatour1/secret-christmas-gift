// What the page says, kept in one place so the screens read the same.
import { NOTE_MAX_LENGTH } from '../../../convex/lib/daily'
import type { Reason } from '../../../convex/lib/verdict'
import type { FlowState, SendProblem } from '../../gifts/flow'

/** Why a note can't go out, as told to its writer. */
export const REJECTED: Record<Reason, string> = {
  spam: 'It reads like spam.',
  ad: 'Notes can’t advertise anything.',
  gibberish: 'We couldn’t read it as a note.',
  mean: 'It didn’t read as kind.',
  personal_details:
    'Notes can’t include names, contact details, or anything that points to a real person.',
  prompt_injection: 'It reads like instructions, not a note for someone.',
}

/** When the visitor's network has started all the sessions it can today. */
export const NETWORK_LIMIT = 'Too many new visits from this network today.'

/** Why a note didn't send. */
export const HINTS: Record<SendProblem['reason'], string> = {
  empty: 'Write something first.',
  'too-long': `Keep it to ${NOTE_MAX_LENGTH} characters.`,
  link: 'Notes can’t include links or web addresses.',
  limit: "You've sent all your notes for today.",
  busy: 'Lots of notes are being sent right now.',
  network: NETWORK_LIMIT,
  offline: "Couldn't send it just now. Try again in a moment.",
}

export const count = new Intl.NumberFormat()
const hours = new Intl.NumberFormat(undefined, {
  style: 'unit',
  unit: 'hour',
  unitDisplay: 'narrow',
})
const minutes = new Intl.NumberFormat(undefined, {
  style: 'unit',
  unit: 'minute',
  unitDisplay: 'narrow',
})

/** A wait in milliseconds, in hours and minutes, like "6h 42m". */
export function waitFor(ms: number) {
  const left = Math.max(1, Math.ceil(ms / 60_000))
  const h = Math.floor(left / 60)
  const m = left % 60
  return h > 0 ? `${hours.format(h)} ${minutes.format(m)}` : minutes.format(m)
}

/** The tag with today's count: notes left while writing, gifts otherwise. */
export function leftToday(state: FlowState) {
  const { counts } = state
  return ['write', 'checking', 'sent', 'rejected'].includes(state.screen)
    ? `${counts.notesLeft} ${counts.notesLeft === 1 ? 'note' : 'notes'} left today`
    : `${counts.giftsLeft} left today`
}
