import { describe, expect, it } from 'vite-plus/test'

import { flow, initialFlow } from './flow'
import type { FlowAction, FlowState } from './flow'
import type { Note } from '.'

const note: Note = {
  id: 'n1' as Note['id'],
  text: 'Rest counts as progress too.',
  score: 2,
  myVote: 0,
}

/** The state after `actions`, from a fresh page with gifts and notes left. */
function after(...actions: Array<FlowAction>): FlowState {
  return actions.reduce(flow, initialFlow({ giftsLeft: 3, notesLeft: 3 }))
}

const opened: FlowAction = {
  type: 'opened',
  result: { kind: 'note', note, giftsLeft: 2 },
  clear: false,
}

describe('opening a gift', () => {
  it('opens, then shows the note and what’s left', () => {
    expect(after({ type: 'openPressed' }).screen).toBe('opening')
    const state = after({ type: 'openPressed' }, opened)
    expect(state.screen).toBe('revealed')
    expect(state.note).toEqual(note)
    expect(state.counts.giftsLeft).toBe(2)
  })

  it('goes to the limit with none left, without opening', () => {
    const state = flow(initialFlow({ giftsLeft: 0, notesLeft: 3 }), {
      type: 'openPressed',
    })
    expect(state.screen).toBe('limit')
  })

  it('stays wrapped, saying why, when it couldn’t open', () => {
    const state = after(
      { type: 'openPressed' },
      { type: 'opened', result: { kind: 'error' }, clear: false },
    )
    expect(state.screen).toBe('wrapped')
    expect(state.openProblem).toEqual({ kind: 'error' })
    expect(after({ type: 'openPressed' }, opened).openProblem).toBe(undefined)
  })

  it('stays wrapped when the visitor’s network has started all it can', () => {
    const result = { kind: 'network' as const, retryAt: 9000 }
    const state = after(
      { type: 'openPressed' },
      { type: 'opened', result, clear: false },
    )
    expect(state.screen).toBe('wrapped')
    expect(state.openProblem).toEqual(result)
  })

  it('goes to the limit when Convex says none are left', () => {
    const state = after(
      { type: 'openPressed' },
      {
        type: 'opened',
        result: { kind: 'limit', nextGiftAt: 1000 },
        clear: false,
      },
    )
    expect(state.screen).toBe('limit')
    expect(state.counts).toMatchObject({ giftsLeft: 0, nextGiftAt: 1000 })
  })

  it('ignores a second press while opening', () => {
    const opening = after({ type: 'openPressed' })
    expect(flow(opening, { type: 'openPressed' })).toBe(opening)
  })
})

describe('voting', () => {
  it('changes the open note, and ignores a late answer about another', () => {
    const state = after(opened, {
      type: 'voted',
      id: 'n1',
      myVote: 1,
      score: 3,
    })
    expect(state.note).toMatchObject({ myVote: 1, score: 3 })
    expect(flow(state, { type: 'voted', id: 'n0', myVote: -1, score: 0 })).toBe(
      state,
    )
  })
})

describe('writing a note', () => {
  it('remembers where it started, through every writing screen', () => {
    const writing = after(opened, { type: 'writePressed' })
    expect(writing.back).toBe('revealed')
    const sent = after(
      opened,
      { type: 'writePressed' },
      {
        type: 'sent',
        result: {
          ok: true,
          status: 'pending',
          noteId: 'n2' as never,
          notesLeft: 2,
        },
      },
      { type: 'checked', result: { status: 'approved' } },
      { type: 'writePressed' },
    )
    expect(sent.back).toBe('revealed')
    expect(flow(sent, { type: 'backPressed' }).screen).toBe('revealed')
  })

  it('keeps a problem until the draft changes', () => {
    const state = after(
      { type: 'writePressed' },
      { type: 'drafted', draft: 'See kindness.com' },
      { type: 'sent', result: { ok: false, reason: 'link', notesLeft: 3 } },
    )
    expect(state.sendProblem).toMatchObject({ reason: 'link' })
    expect(state.screen).toBe('write')
    expect(
      flow(state, { type: 'drafted', draft: 'Be kind.' }).sendProblem,
    ).toBe(undefined)
  })

  it('has no notes left after the daily limit', () => {
    const state = after(
      { type: 'writePressed' },
      {
        type: 'sent',
        result: { ok: false, reason: 'limit', retryAt: 5000 },
      },
    )
    expect(state.counts.notesLeft).toBe(0)
  })

  it('checks a sent note, keeping it for the support screen', () => {
    const sending = after(
      { type: 'writePressed' },
      { type: 'drafted', draft: 'You are doing great.' },
      {
        type: 'sent',
        result: {
          ok: true,
          status: 'pending',
          noteId: 'n2' as never,
          notesLeft: 2,
        },
      },
    )
    expect(sending).toMatchObject({
      screen: 'checking',
      draft: '',
      sentNote: 'You are doing great.',
      counts: { notesLeft: 2 },
    })
    expect(
      flow(sending, { type: 'checked', result: { status: 'approved' } }),
    ).toMatchObject({ screen: 'sent', reviewed: true })
    expect(
      flow(sending, { type: 'checked', result: { status: 'needs_review' } }),
    ).toMatchObject({ screen: 'sent', reviewed: false })
    expect(
      flow(sending, { type: 'checked', result: 'too slow' }),
    ).toMatchObject({ screen: 'sent', reviewed: false })
    expect(
      flow(sending, {
        type: 'checked',
        result: { status: 'rejected', reasons: ['ad'] },
      }),
    ).toMatchObject({ screen: 'rejected', reasons: ['ad'] })
    expect(
      flow(sending, {
        type: 'checked',
        result: { status: 'distress', comfort: 'You matter.' },
      }),
    ).toMatchObject({ screen: 'distress', comfort: 'You matter.' })
    expect(
      flow(sending, { type: 'checked', result: { status: 'pending' } }),
    ).toBe(sending)
  })

  it('goes straight to support for clear distress', () => {
    const state = after(
      { type: 'writePressed' },
      {
        type: 'sent',
        result: {
          ok: true,
          status: 'distress',
          comfort: 'You matter.',
          notesLeft: 3,
        },
      },
    )
    expect(state).toMatchObject({ screen: 'distress', comfort: 'You matter.' })
  })
})

describe('opening another', () => {
  it('wraps a new gift, or goes to the limit with none left', () => {
    expect(after(opened, { type: 'anotherPressed' }).screen).toBe('wrapped')
    const last = after({
      type: 'opened',
      result: { kind: 'note', note, giftsLeft: 0 },
      clear: false,
    })
    expect(flow(last, { type: 'anotherPressed' }).screen).toBe('limit')
  })
})
