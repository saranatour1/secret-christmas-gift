import { useEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'

import {
  GIFTS_PER_DAY,
  NOTES_PER_DAY,
  NOTE_MAX_LENGTH,
} from '../../convex/daily'
import {
  checkNote,
  openGift,
  report,
  today as loadToday,
  vote,
  writeNote,
} from '../gifts'
import type { Note, Opened, Sent, Today } from '../gifts'
import type { ReportReason } from '../../convex/moderation'
import type { Reason } from '../../convex/verdict'
import { pickBackground } from '../gifts/backgrounds'
import type { Background } from '../gifts/backgrounds'
import { pickScene, timeOfDay } from '../gifts/scenes'
import type { Scene, TimeOfDay } from '../gifts/scenes'
import { FrostyWindow } from './FrostyWindow'
import { Garland } from './Garland'
import { GiftTag } from './GiftTag'
import { PaintedBackground } from './PaintedBackground'
import { Present } from './Present'
import { ScenePrint } from './ScenePrint'
import { Support } from './Support'

type Screen =
  | 'wrapped'
  | 'opening'
  | 'revealed'
  | 'write'
  | 'checking'
  | 'sent'
  | 'rejected'
  | 'distress'
  | 'limit'

/** How often, and how many times, to ask whether a sent note was checked. */
const CHECK_EVERY = 1500
const CHECK_TRIES = 40

/**
 * Light on the table for each time of day: soft window light in the morning,
 * bright at midday, a low amber glow at night. The edges fall off a little.
 */
const LIGHTS: Record<TimeOfDay, string> = {
  morning: light('rgb(255 214 150 / 0.2)', 'rgb(20 8 2 / 0.4)'),
  midday: light('rgb(255 236 205 / 0.14)', 'rgb(20 8 2 / 0.32)'),
  night: light('rgb(255 170 90 / 0.22)', 'rgb(10 4 1 / 0.6)'),
}

/** Why a note can't go out, as told to its writer. */
const REJECTED: Record<Reason, string> = {
  spam: 'It reads like spam.',
  ad: 'Notes can’t advertise anything.',
  gibberish: 'We couldn’t read it as a note.',
  mean: 'It didn’t read as kind.',
  personal_details:
    'Notes can’t include names, contact details, or anything that points to a real person.',
  prompt_injection: 'It reads like instructions, not a note for someone.',
}

/** When the visitor's network has started all the sessions it can today. */
const NETWORK_LIMIT = 'Too many new visits from this network today.'

const HINTS: Record<Exclude<Sent, { ok: true }>['reason'], string> = {
  empty: 'Write something first.',
  'too-long': `Keep it to ${NOTE_MAX_LENGTH} characters.`,
  link: 'Notes can’t include links or web addresses.',
  limit: "You've sent all your notes for today.",
  busy: 'Lots of notes are being sent right now.',
  network: NETWORK_LIMIT,
  offline: "Couldn't send it just now. Try again in a moment.",
}

/** What a reader can say is wrong with a note, in the order shown. */
const REPORT_REASONS: Array<{ reason: ReportReason; label: string }> = [
  { reason: 'mean', label: 'Mean or hurtful' },
  { reason: 'personal_details', label: 'About a real person' },
  { reason: 'spam', label: 'Spam or an ad' },
  { reason: 'other', label: 'Something else' },
]

const count = new Intl.NumberFormat()
const signed = new Intl.NumberFormat(undefined, { signDisplay: 'exceptZero' })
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

export function SecretGift() {
  const [screen, setScreen] = useState<Screen>('wrapped')
  const [back, setBack] = useState<Screen>('wrapped')
  const [counts, setCounts] = useState<Today>({
    giftsLeft: GIFTS_PER_DAY,
    notesLeft: NOTES_PER_DAY,
  })
  const [time, setTime] = useState<TimeOfDay>()
  const [scene, setScene] = useState<Scene>()
  const [background, setBackground] = useState<Background>()
  const [note, setNote] = useState<Note>()
  const [reporting, setReporting] = useState<
    'idle' | 'choosing' | 'sending' | 'done'
  >('idle')
  const [reportHint, setReportHint] = useState('')
  const [clear, setClear] = useState(false)
  const [draft, setDraft] = useState('')
  const [hint, setHint] = useState('')
  const [openHint, setOpenHint] = useState('')
  const [sending, setSending] = useState(false)
  const [sentNote, setSentNote] = useState('')
  const [reviewed, setReviewed] = useState(true)
  const [reasons, setReasons] = useState<Array<Reason>>([])
  const [comfort, setComfort] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const opening = useRef<Promise<Opened> | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const firstScreen = useRef(true)

  // The scene follows the visitor's own clock, so it's picked in the browser.
  // The background is random, so it's picked there too, after hydration.
  useEffect(() => {
    const t = timeOfDay(new Date().getHours())
    setTime(t)
    setScene(pickScene(t))
    setBackground(pickBackground())
    let live = true
    void loadToday().then((c) => {
      if (live) setCounts(c)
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
    if (counts.giftsLeft === 0) {
      setScreen('limit')
      return
    }
    opening.current = openGift()
    setScreen('opening')
  }

  function opened() {
    void opening.current?.then((result) => {
      setOpenHint(
        result.kind === 'error'
          ? "Couldn't open it just now. Try again in a moment."
          : result.kind === 'busy'
            ? `Lots of gifts are being opened right now. Try again in ${waitFor(result.retryAt - Date.now())}.`
            : result.kind === 'network'
              ? `${NETWORK_LIMIT} Try again in ${waitFor(result.retryAt - Date.now())}.`
              : '',
      )
      if (
        result.kind === 'error' ||
        result.kind === 'busy' ||
        result.kind === 'network'
      ) {
        setScreen('wrapped')
        return
      }
      if (result.kind === 'limit') {
        setCounts((c) => ({
          ...c,
          giftsLeft: 0,
          nextGiftAt: result.nextGiftAt,
        }))
        setScreen('limit')
        return
      }
      setNote(result.note)
      setReporting('idle')
      setReportHint('')
      setCounts((c) => ({
        ...c,
        giftsLeft: result.giftsLeft,
        nextGiftAt: result.nextGiftAt,
      }))
      setClear(reducedMotion())
      setScreen('revealed')
    })
  }

  function openAnother() {
    if (counts.giftsLeft === 0) {
      setScreen('limit')
      return
    }
    if (time) setScene((s) => pickScene(time, s?.key))
    setBackground((b) => pickBackground(b?.key))
    setScreen('wrapped')
  }

  function startWriting() {
    if (
      !['write', 'checking', 'sent', 'rejected', 'distress'].includes(screen)
    ) {
      setBack(screen)
    }
    setHint('')
    setScreen('write')
  }

  async function send() {
    if (sending) return
    setSending(true)
    const result = await writeNote(draft)
    setSending(false)
    if (result.ok) {
      setCounts((c) => ({ ...c, notesLeft: result.notesLeft }))
      setSentNote(draft)
      setDraft('')
      if (result.status === 'distress') {
        setComfort(result.comfort)
        setScreen('distress')
        return
      }
      setScreen('checking')
      await waitForCheck(result.noteId)
      return
    }
    if (result.reason === 'limit') setCounts((c) => ({ ...c, notesLeft: 0 }))
    setHint(
      'retryAt' in result
        ? `${HINTS[result.reason]} Try again in ${waitFor(result.retryAt - Date.now())}.`
        : HINTS[result.reason],
    )
  }

  /**
   * Waits for the AI check on the visitor's note. A check that takes too long
   * is left to finish on its own: the note joins the pool once it passes.
   */
  async function waitForCheck(noteId: Parameters<typeof checkNote>[0]) {
    for (let i = 0; i < CHECK_TRIES; i++) {
      await new Promise((done) => setTimeout(done, CHECK_EVERY))
      const checked = await checkNote(noteId)
      if (checked.status === 'pending') continue
      if (checked.status === 'distress') {
        setComfort(checked.comfort)
        setScreen('distress')
        return
      }
      if (checked.status === 'rejected') {
        setReasons(checked.reasons)
        setScreen('rejected')
        return
      }
      setReviewed(checked.status === 'approved')
      setScreen('sent')
      return
    }
    setReviewed(false)
    setScreen('sent')
  }

  async function sendReport(reason: ReportReason) {
    const id = note?.id
    if (!id || reporting === 'sending') return
    setReporting('sending')
    setReportHint('')
    const result = await report(id, reason)
    if (result.ok) {
      setReporting('done')
      return
    }
    setReporting('choosing')
    const wait = result.retryAt && waitFor(result.retryAt - Date.now())
    setReportHint(
      !wait
        ? 'Couldn’t send that just now. Try again in a moment.'
        : result.network
          ? `${NETWORK_LIMIT} Try again in ${wait}.`
          : `You’ve reported all you can for today. Try again in ${wait}.`,
    )
  }

  async function castVote(value: 1 | -1) {
    const id = note?.id
    if (!note || !id) return
    const before = note
    const next = note.myVote === value ? 0 : value
    setNote({ ...note, myVote: next, score: note.score - note.myVote + next })
    try {
      const saved = await vote(id, next)
      setNote((n) => (n && n.id === id ? { ...n, ...saved } : n))
    } catch {
      setNote((n) => (n && n.id === id ? before : n))
    }
  }

  const writing = ['write', 'checking', 'sent', 'rejected'].includes(screen)
  const tag = writing
    ? `${counts.notesLeft} ${counts.notesLeft === 1 ? 'note' : 'notes'} left today`
    : `${counts.giftsLeft} left today`

  return (
    <main className="table-top relative flex min-h-screen flex-col overflow-hidden text-ink">
      <PaintedBackground background={background} />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-[background] duration-700"
        style={{ background: time ? LIGHTS[time] : undefined }}
      />
      <Garland />
      <div className="relative mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center gap-[18px] px-5 pt-16 pb-7 lg:max-w-[540px]">
        {screen !== 'revealed' && screen !== 'distress' && (
          <ScenePrint scene={scene} tag={tag} />
        )}

        {(screen === 'wrapped' || screen === 'opening') && (
          <>
            <Present
              opening={screen === 'opening'}
              onOpen={open}
              onOpened={opened}
            />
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
                  {openHint || 'Tap the box to open it.'}
                </p>
              </div>
              <button type="button" className="btn" onClick={startWriting}>
                Write a note
              </button>
            </section>
          </>
        )}

        {screen === 'revealed' && note && scene && (
          <div className="relative mt-3">
            <GiftTag
              live
              className="absolute -top-4 -right-2 z-10 rotate-[6deg]"
            >
              {tag}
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
                <button
                  type="button"
                  className="btn btn-icon"
                  aria-label="Show note"
                  aria-pressed={clear}
                  onClick={() => setClear((c) => !c)}
                >
                  {clear ? <EyeOffIcon /> : <EyeIcon />}
                </button>
                <FrostyWindow
                  text={note.text}
                  sceneUrl={scene.url}
                  clear={clear}
                />
              </div>
              <p className="sr-only">{note.text}</p>
              <p className="mt-2.5 text-sm leading-5 text-muted">
                Wipe the frosty window to read it, or press the eye.
              </p>
              {note.id && (
                <div className="mt-3.5 flex items-center justify-between gap-3">
                  <div
                    role="group"
                    aria-label="Rate this note"
                    className="flex items-center gap-1.5"
                  >
                    <button
                      type="button"
                      className="btn btn-icon"
                      aria-label="Upvote"
                      aria-pressed={note.myVote === 1}
                      onClick={() => void castVote(1)}
                    >
                      <ArrowIcon up />
                    </button>
                    <p
                      aria-live="polite"
                      className="m-0 min-w-11 text-center text-base leading-5 font-extrabold tabular-nums"
                    >
                      <span className="sr-only">Score </span>
                      {signed.format(note.score)}
                    </p>
                    <button
                      type="button"
                      className="btn btn-icon"
                      aria-label="Downvote"
                      aria-pressed={note.myVote === -1}
                      onClick={() => void castVote(-1)}
                    >
                      <ArrowIcon />
                    </button>
                  </div>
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
                {note.myVote === -1
                  ? 'Got it. You won’t get this note again.'
                  : ''}
              </p>
              {note.id && (
                <div className="mt-2.5">
                  {reporting === 'idle' && (
                    <button
                      type="button"
                      className="m-0 cursor-pointer border-0 bg-transparent p-0 text-sm leading-5 font-semibold text-muted underline underline-offset-2"
                      onClick={() => setReporting('choosing')}
                    >
                      Report this note
                    </button>
                  )}
                  {(reporting === 'choosing' || reporting === 'sending') && (
                    <fieldset className="m-0 min-w-0 border-0 p-0">
                      <legend className="p-0 text-sm leading-5 font-bold">
                        What’s wrong with it?
                      </legend>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {REPORT_REASONS.map(({ reason, label }) => (
                          <button
                            key={reason}
                            type="button"
                            className="btn btn-small"
                            onClick={() => void sendReport(reason)}
                          >
                            {label}
                          </button>
                        ))}
                        <button
                          type="button"
                          className="btn btn-small"
                          onClick={() => setReporting('idle')}
                        >
                          Cancel
                        </button>
                      </div>
                    </fieldset>
                  )}
                  <p
                    aria-live="polite"
                    className="mt-2 text-sm leading-5 text-muted empty:mt-0"
                  >
                    {reporting === 'done'
                      ? 'Thanks for telling us. A person will look at it, and you won’t get this note again.'
                      : reportHint}
                  </p>
                </div>
              )}
              <div className="mt-4 flex gap-2.5">
                <button
                  type="button"
                  className="btn flex-1"
                  onClick={startWriting}
                >
                  Write a note
                </button>
                <button
                  type="button"
                  className="btn btn-primary flex-1"
                  onClick={openAnother}
                >
                  Open another
                </button>
              </div>
            </section>
          </div>
        )}

        {screen === 'write' && counts.notesLeft > 0 && (
          <section className="card rise p-[18px]">
            <h2
              ref={heading}
              tabIndex={-1}
              className="text-[19px] leading-[26px] font-extrabold outline-none"
            >
              Write a note
            </h2>
            <p className="mt-1 text-[15px] leading-[22px] text-muted">
              It goes to someone at random. No names, ever.
            </p>
            <label htmlFor="note-text" className="sr-only">
              Your note
            </label>
            <textarea
              id="note-text"
              className="field mt-3.5 block w-full resize-none rounded-xl border-0 bg-paper px-3.5 py-3 font-hand text-lg leading-[27px] font-medium text-ink shadow-[inset_0_0_0_1.5px_#d9bd98]"
              rows={4}
              maxLength={NOTE_MAX_LENGTH}
              placeholder="You're doing better than you think."
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value)
                setHint('')
              }}
            />
            <p
              aria-live="polite"
              className="mt-2 flex justify-between gap-3 text-[13px] leading-[18px] text-muted"
            >
              <span>{hint}</span>
              <span className="tabular-nums">
                {draft.length}/{NOTE_MAX_LENGTH}
              </span>
            </p>
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                className="btn flex-1"
                onClick={() => setScreen(back)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary flex-1"
                onClick={() => void send()}
              >
                {sending ? 'Sending…' : 'Send'}
              </button>
            </div>
          </section>
        )}

        {screen === 'write' && counts.notesLeft === 0 && (
          <Message
            heading={heading}
            title="No notes left today"
            body="You can write more after midnight."
          >
            <button
              type="button"
              className="btn flex-1"
              onClick={() => setScreen(back)}
            >
              Back
            </button>
          </Message>
        )}

        {screen === 'checking' && (
          <section className="card rise p-[18px]" aria-busy="true">
            <h2
              ref={heading}
              tabIndex={-1}
              className="text-[19px] leading-[26px] font-extrabold outline-none"
            >
              Reading your note…
            </h2>
            <p
              aria-live="polite"
              className="mt-1 text-[15px] leading-[22px] text-muted"
            >
              Every note is read before it goes to someone. This takes a few
              seconds.
            </p>
          </section>
        )}

        {screen === 'distress' && (
          <Support
            heading={heading}
            comfort={comfort}
            writtenIn={sentNote}
            onBack={() => setScreen(back)}
          />
        )}

        {screen === 'rejected' && (
          <Message
            heading={heading}
            title="This one can’t go out."
            body={
              <>
                {reasons.map((r) => REJECTED[r]).join(' ')} Notes here are for
                cheering up a stranger.
              </>
            }
          >
            {counts.notesLeft > 0 && (
              <button
                type="button"
                className="btn flex-1"
                onClick={startWriting}
              >
                Write another
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary flex-1"
              onClick={() => setScreen(back)}
            >
              Back
            </button>
          </Message>
        )}

        {screen === 'sent' && (
          <Message
            heading={heading}
            title="Sent."
            body={
              reviewed
                ? 'Someone will open it soon.'
                : 'A person will read it first, then it goes to someone.'
            }
          >
            {counts.notesLeft > 0 && (
              <button
                type="button"
                className="btn flex-1"
                onClick={startWriting}
              >
                Write another
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary flex-1"
              onClick={() => setScreen(back)}
            >
              Back
            </button>
          </Message>
        )}

        {screen === 'limit' && (
          <Message
            heading={heading}
            title="That's all for today."
            body={
              <>
                You've opened all {GIFTS_PER_DAY}. Your next gift is ready{' '}
                {counts.nextGiftAt === undefined ? (
                  'after midnight'
                ) : (
                  <>
                    in{' '}
                    <strong className="text-ink">
                      {waitFor(counts.nextGiftAt - now)}
                    </strong>
                  </>
                )}
                .
              </>
            }
          >
            <button
              type="button"
              className="btn btn-primary flex-1"
              onClick={startWriting}
            >
              Write a note
            </button>
          </Message>
        )}
      </div>
    </main>
  )
}

function Message({
  heading,
  title,
  body,
  children,
}: {
  heading: RefObject<HTMLHeadingElement | null>
  title: string
  body: ReactNode
  children: ReactNode
}) {
  return (
    <section className="card rise p-[18px]">
      <h2
        ref={heading}
        tabIndex={-1}
        className="text-[19px] leading-[26px] font-extrabold outline-none"
      >
        {title}
      </h2>
      <p className="mt-1 text-[15px] leading-[22px] text-muted">{body}</p>
      <div className="mt-4 flex gap-2.5">{children}</div>
    </section>
  )
}

function light(glow: string, edges: string) {
  return `radial-gradient(90% 55% at 50% 0%, ${glow} 0%, transparent 70%), radial-gradient(140% 100% at 50% 45%, transparent 50%, ${edges} 100%)`
}

/** A wait in milliseconds, in hours and minutes, like "6h 42m". */
function waitFor(ms: number) {
  const left = Math.max(1, Math.ceil(ms / 60_000))
  const h = Math.floor(left / 60)
  const m = left % 60
  return h > 0 ? `${hours.format(h)} ${minutes.format(m)}` : minutes.format(m)
}

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function EyeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <path d="m2 2 20 20" />
    </svg>
  )
}

function ArrowIcon({ up = false }: { up?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {up ? (
        <>
          <path d="m5 12 7-7 7 7" />
          <path d="M12 19V5" />
        </>
      ) : (
        <>
          <path d="M12 5v14" />
          <path d="m19 12-7 7-7-7" />
        </>
      )}
    </svg>
  )
}
