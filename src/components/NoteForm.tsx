import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import { NOTE_MAX_LENGTH } from '../../convex/messages'
import { sendNote } from '../gifts'

type Status = 'writing' | 'sending' | 'sent'

/**
 * Lets a visitor leave a kind note for someone else. It joins other visitors'
 * gift decks right away, with no name on it.
 */
export function NoteForm() {
  const id = useId()
  const [text, setText] = useState('')
  const [status, setStatus] = useState<Status>('writing')
  const [error, setError] = useState<string>()
  // Focus the box again when "Write another" brings the form back.
  const [another, setAnother] = useState(false)
  const thanksRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (status === 'sent') thanksRef.current?.focus()
  }, [status])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (status === 'sending') return
    if (!text.trim()) {
      setError('Write a few words first.')
      return
    }
    setStatus('sending')
    setError(undefined)
    try {
      await sendNote(text)
      setText('')
      setStatus('sent')
    } catch {
      setStatus('writing')
      setError("That didn't send. Please try again.")
    }
  }

  return (
    <section
      aria-label="Leave a note for someone else"
      className="gift-reveal mt-6 w-full max-w-lg rounded-3xl bg-(--card) p-6 text-left text-(--ink) shadow-xl sm:p-8"
    >
      {status === 'sent' ? (
        <div
          ref={thanksRef}
          tabIndex={-1}
          role="status"
          className="outline-none"
        >
          <p className="text-lg font-semibold">
            Thank you. Someone will open it soon.
          </p>
          <button
            type="button"
            onClick={() => {
              setAnother(true)
              setStatus('writing')
            }}
            className="mt-3 cursor-pointer text-sm font-semibold text-(--accent) underline underline-offset-4"
          >
            Write another
          </button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <label htmlFor={id} className="block text-lg font-semibold">
            Write something nice for someone else to read
          </label>
          <p id={`${id}-hint`} className="mt-1 text-sm text-(--ink)/75">
            It goes into another visitor's gifts, with no name on it.
          </p>
          <textarea
            id={id}
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setError(undefined)
            }}
            maxLength={NOTE_MAX_LENGTH}
            rows={3}
            autoFocus={another}
            aria-describedby={`${id}-hint`}
            aria-invalid={error ? true : undefined}
            placeholder="You're doing better than you think."
            className="mt-4 block w-full resize-y rounded-2xl border border-(--ink)/20 bg-white/60 p-3 text-base text-(--ink) placeholder:text-(--ink)/50 focus:outline-2 focus:outline-offset-2 focus:outline-(--accent)"
          />
          {error && (
            <p
              role="alert"
              className="mt-2 text-sm font-semibold text-(--accent)"
            >
              {error}
            </p>
          )}
          <div className="mt-3 flex items-center justify-between gap-4">
            <span className="text-sm text-(--ink)/75">
              {text.length} / {NOTE_MAX_LENGTH}
            </span>
            <button
              type="submit"
              className="cursor-pointer rounded-full bg-(--accent) px-5 py-2.5 font-semibold text-(--card) hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--accent)"
            >
              {status === 'sending' ? 'Sending…' : 'Send it'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
