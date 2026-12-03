// Where a visitor is on the page, and what each step leaves behind: plain
// data and a reducer, so every move between screens can be tested without
// a browser. The words for each state live with the screens that show them.
import type { Reason } from '../../convex/lib/verdict'
import type { Checked, Note, Opened, Sent, Today } from '.'

export type Screen =
  | 'wrapped'
  | 'opening'
  | 'revealed'
  | 'write'
  | 'checking'
  | 'sent'
  | 'rejected'
  | 'distress'
  | 'limit'

/** Why sending failed: the note itself, the visitor's limits, or the network. */
export type SendProblem = Exclude<Sent, { ok: true }>

export type FlowState = {
  screen: Screen
  /** Where Back and Cancel return to from writing. */
  back: Screen
  counts: Today
  /** The note in the opened gift. */
  note?: Note
  /** Whether the frosty window is wiped clear. */
  clear: boolean
  draft: string
  /** Why the last gift didn't open, shown on the wrapped present. */
  openProblem?:
    | { kind: 'error' }
    | { kind: 'busy' | 'network'; retryAt: number }
  /** Why the last note didn't send, until the visitor edits it. */
  sendProblem?: SendProblem
  /** The note the visitor sent last, for the support screen. */
  sentNote: string
  /** Whether the AI check approved it, or a person reads it first. */
  reviewed: boolean
  /** Why the AI check rejected it. */
  reasons: Array<Reason>
  /** A kind note for a writer who seems to be struggling. */
  comfort: string
}

export type FlowAction =
  | { type: 'counted'; counts: Today }
  | { type: 'openPressed' }
  | { type: 'opened'; result: Opened; clear: boolean }
  | { type: 'anotherPressed' }
  | { type: 'writePressed' }
  | { type: 'backPressed' }
  | { type: 'clearChanged'; clear: boolean }
  | { type: 'drafted'; draft: string }
  | { type: 'sent'; result: Sent }
  | { type: 'checked'; result: Checked | 'too slow' }
  | { type: 'voted'; id: string; myVote: number; score: number }

export function initialFlow(counts: Today): FlowState {
  return {
    screen: 'wrapped',
    back: 'wrapped',
    counts,
    clear: false,
    draft: '',
    sentNote: '',
    reviewed: true,
    reasons: [],
    comfort: '',
  }
}

/** Screens that belong to writing, which Back never returns to. */
const WRITING: ReadonlyArray<Screen> = [
  'write',
  'checking',
  'sent',
  'rejected',
  'distress',
]

export function flow(state: FlowState, action: FlowAction): FlowState {
  switch (action.type) {
    case 'counted':
      return { ...state, counts: action.counts }

    case 'openPressed':
      if (state.screen !== 'wrapped') return state
      return {
        ...state,
        screen: state.counts.giftsLeft === 0 ? 'limit' : 'opening',
      }

    case 'opened': {
      const { result } = action
      if (
        result.kind === 'error' ||
        result.kind === 'busy' ||
        result.kind === 'network'
      ) {
        return { ...state, screen: 'wrapped', openProblem: result }
      }
      if (result.kind === 'limit') {
        const counts = {
          ...state.counts,
          giftsLeft: 0,
          nextGiftAt: result.nextGiftAt,
        }
        return { ...state, screen: 'limit', counts, openProblem: undefined }
      }
      return {
        ...state,
        screen: 'revealed',
        note: result.note,
        clear: action.clear,
        openProblem: undefined,
        counts: {
          ...state.counts,
          giftsLeft: result.giftsLeft,
          nextGiftAt: result.nextGiftAt,
        },
      }
    }

    case 'anotherPressed':
      return {
        ...state,
        screen: state.counts.giftsLeft === 0 ? 'limit' : 'wrapped',
      }

    case 'writePressed':
      return {
        ...state,
        screen: 'write',
        back: WRITING.includes(state.screen) ? state.back : state.screen,
        sendProblem: undefined,
      }

    case 'backPressed':
      return { ...state, screen: state.back }

    case 'clearChanged':
      return { ...state, clear: action.clear }

    case 'drafted':
      return { ...state, draft: action.draft, sendProblem: undefined }

    case 'sent': {
      const { result } = action
      if (!result.ok) {
        const counts =
          result.reason === 'limit'
            ? { ...state.counts, notesLeft: 0 }
            : state.counts
        return { ...state, counts, sendProblem: result }
      }
      const sent = {
        ...state,
        counts: { ...state.counts, notesLeft: result.notesLeft },
        sentNote: state.draft,
        draft: '',
      }
      return result.status === 'distress'
        ? { ...sent, screen: 'distress', comfort: result.comfort }
        : { ...sent, screen: 'checking' }
    }

    case 'checked': {
      // A visitor who left the checking screen has moved on.
      if (state.screen !== 'checking') return state
      const { result } = action
      if (result === 'too slow') {
        return { ...state, screen: 'sent', reviewed: false }
      }
      switch (result.status) {
        case 'pending':
          return state
        case 'distress':
          return { ...state, screen: 'distress', comfort: result.comfort }
        case 'rejected':
          return { ...state, screen: 'rejected', reasons: result.reasons }
        default:
          return {
            ...state,
            screen: 'sent',
            reviewed: result.status === 'approved',
          }
      }
    }

    case 'voted':
      // A late answer about a note the visitor has moved on from changes nothing.
      if (state.note?.id !== action.id) return state
      return {
        ...state,
        note: { ...state.note, myVote: action.myVote, score: action.score },
      }
  }
}
