import { useEffect, useReducer, useRef, useState } from 'react'
import { track } from '@databuddy/sdk'

import { GIFTS_PER_DAY, NOTES_PER_DAY } from '../../convex/lib/daily'
import type { ReportReason } from '../../convex/lib/moderation'
import {
  checkNote,
  openGift,
  report,
  today as loadToday,
  vote,
  writeNote,
} from '../gifts'
import type { Opened } from '../gifts'
import { pickBackground } from '../gifts/backgrounds'
import type { Background } from '../gifts/backgrounds'
import { flow, initialFlow } from '../gifts/flow'
import { timeOfDay } from '../gifts/time'
import type { TimeOfDay } from '../gifts/time'
import type { Vote } from './ui/VoteToggle'
import { NETWORK_LIMIT, waitFor } from './screens/words'

/** How often, and how many times, to ask whether a sent note was checked. */
const CHECK_EVERY = 1500
const CHECK_TRIES = 40

/**
 * The page's state (see gifts/flow.ts) and everything that talks to Convex
 * or the browser: loading today's counts, opening gifts, sending notes and
 * waiting for their check, voting, reporting, the painting and the visitor's
 * time of day, and moving focus to each new screen's heading.
 */
export function useGiftFlow() {
  const [state, dispatch] = useReducer(
    flow,
    { giftsLeft: GIFTS_PER_DAY, notesLeft: NOTES_PER_DAY },
    initialFlow,
  )
  const [time, setTime] = useState<TimeOfDay>()
  const [background, setBackground] = useState<Background>()
  const [now, setNow] = useState(() => Date.now())
  const opening = useRef<Promise<Opened> | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const firstScreen = useRef(true)
  const { screen, note, draft } = state

  // The light follows the visitor's own clock, so it's set in the browser.
  // The background is random, so it's picked there too, after hydration.
  useEffect(() => {
    setTime(timeOfDay(new Date().getHours()))
    setBackground(pickBackground())
    let live = true
    void loadToday().then((counts) => {
      if (live) dispatch({ type: 'counted', counts })
    })
    return () => {
      live = false
    }
  }, [])

  // Each new screen's heading takes focus, for keyboard and screen reader users.
  useEffect(() => {
    if (firstScreen.current) {
      firstScreen.current = false
      return
    }
    if (screen !== 'opening' && screen !== 'checking') heading.current?.focus()
  }, [screen])

  // Keeps the countdown on the limit screen current.
  useEffect(() => {
    if (screen !== 'limit') return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [screen])

  function open() {
    if (screen !== 'wrapped') return
    if (state.counts.giftsLeft > 0) opening.current = openGift()
    dispatch({ type: 'openPressed' })
  }

  /** Once the present has finished opening, shows what was in it. */
  function opened() {
    void opening.current?.then((result) => {
      if (result.kind === 'note') track('gift_opened')
      dispatch({ type: 'opened', result, clear: reducedMotion() })
    })
  }

  function openAnother() {
    if (state.counts.giftsLeft > 0) {
      setBackground((b) => pickBackground(b?.key))
    }
    dispatch({ type: 'anotherPressed' })
  }

  /**
   * Sends the draft. The Send button stays pending until Convex answers, not
   * through the AI check, which the checking screen waits for instead.
   */
  async function send() {
    const result = await writeNote(draft)
    dispatch({ type: 'sent', result })
    // A struggling writer's note isn't kept, and isn't counted here either.
    if (result.ok && result.status === 'pending') {
      track('note_sent')
      void waitForCheck(result.noteId)
    }
  }

  /**
   * Waits for the AI check on the visitor's note. A check that takes too long
   * is left to finish on its own: the note joins the pool once it passes.
   */
  async function waitForCheck(noteId: Parameters<typeof checkNote>[0]) {
    for (let i = 0; i < CHECK_TRIES; i++) {
      await new Promise((done) => setTimeout(done, CHECK_EVERY))
      const result = await checkNote(noteId)
      if (result.status === 'pending') continue
      dispatch({ type: 'checked', result })
      return
    }
    dispatch({ type: 'checked', result: 'too slow' })
  }

  /** Sets the visitor's vote at once, and puts it back if Convex refuses. */
  async function castVote(next: Vote) {
    const id = note?.id
    if (!note || !id) return
    const { myVote, score } = note
    dispatch({
      type: 'voted',
      id,
      myVote: next,
      score: score - myVote + next,
    })
    try {
      dispatch({ type: 'voted', id, ...(await vote(id, next)) })
    } catch {
      dispatch({ type: 'voted', id, myVote, score })
    }
  }

  /**
   * Reports the note, for ReportMenu: null once it's in, or what to tell the
   * reader if it isn't.
   */
  async function sendReport(reason: ReportReason) {
    const id = note?.id
    if (!id) return 'Couldn’t send that just now. Try again in a moment.'
    const result = await report(id, reason)
    if (result.ok) return null
    if (!result.retryAt)
      return 'Couldn’t send that just now. Try again in a moment.'
    const wait = waitFor(result.retryAt - Date.now())
    return result.network
      ? `${NETWORK_LIMIT} Try again in ${wait}.`
      : `You’ve reported all you can for today. Try again in ${wait}.`
  }

  return {
    state,
    time,
    background,
    now,
    heading,
    open,
    opened,
    openAnother,
    send,
    castVote,
    sendReport,
    startWriting: () => dispatch({ type: 'writePressed' }),
    goBack: () => dispatch({ type: 'backPressed' }),
    setClear: (clear: boolean) => dispatch({ type: 'clearChanged', clear }),
    setDraft: (next: string) => dispatch({ type: 'drafted', draft: next }),
  }
}

export type GiftFlow = ReturnType<typeof useGiftFlow>

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
