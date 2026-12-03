// @vitest-environment jsdom
// The page, with Convex stubbed out: what a visitor can press and where it
// takes them. The gift functions are replaced by ones each test controls.
import '../test/dom'

import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { settle } from '@ui-sdk/core/testing'
import { createAgent } from '@ui-sdk/react/agent'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import type { Checked, Sent } from '../gifts'
import { SecretGift } from './SecretGift'

const gifts = vi.hoisted(() => ({
  today: vi.fn(),
  openGift: vi.fn(),
  writeNote: vi.fn(),
  checkNote: vi.fn(),
  vote: vi.fn(),
  report: vi.fn(),
}))
vi.mock('../gifts', () => gifts)

// One bridge for the file: it remembers components earlier tests removed.
const agent = createAgent()

/** What an agent sees on the page now: every component, by name. */
const onPage = () =>
  agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')

beforeEach(() => {
  vi.clearAllMocks()
  gifts.today.mockResolvedValue({ giftsLeft: 3, notesLeft: 3 })
})

describe('the first screen', () => {
  it('names every button', async () => {
    render(<SecretGift />)
    expect(
      await screen.findByRole('button', { name: 'Open your gift' }),
    ).toBeTruthy()
    const card = screen
      .getByRole('heading', { name: 'Someone left you a gift.' })
      .closest('section')!
    expect(
      within(card)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Write a note'])
  })
})

describe('an agent', () => {
  it('finds the first screen’s controls by name, and can start a note', async () => {
    render(<SecretGift />)
    await screen.findByRole('button', { name: 'Write a note' })
    const components = onPage()
    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`,
      ).toBeTruthy()
    }
    expect(components.map((entry) => entry.label)).toEqual([
      'Open your gift',
      'Write a note',
    ])

    const result = await agent.act({
      steps: [{ ref: 'Write a note', action: 'press' }],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(screen.getByRole('textbox', { name: 'Your note' })).toBeTruthy()
  })
})

describe('an opened gift', () => {
  /** Opens a gift holding note n1, voted on by nobody yet. */
  async function openNote(user: ReturnType<typeof userEvent.setup>, score = 2) {
    gifts.openGift.mockResolvedValue({
      kind: 'note',
      note: {
        id: 'n1',
        slug: 'Ab3dEf6hIj9k',
        text: 'Rest counts as progress too.',
        views: 3,
        score,
        myVote: 0,
      },
      giftsLeft: 2,
    })
    render(<SecretGift />)
    await user.click(
      await screen.findByRole('button', { name: 'Open your gift' }),
    )
    await screen.findByRole('heading', { name: /A note for you/ })
    await act(() => settle())
  }

  it('votes, and takes the vote back', async () => {
    gifts.vote
      .mockResolvedValueOnce({ score: 3, myVote: 1 })
      .mockResolvedValueOnce({ score: 2, myVote: 0 })
    const user = userEvent.setup()
    await openNote(user)
    const group = screen.getByRole('group', { name: 'Rate this note' })
    const up = within(group).getByRole('button', { name: 'Upvote' })

    await user.click(up)
    expect(gifts.vote).toHaveBeenLastCalledWith('n1', 1)
    await vi.waitFor(() => expect(group.textContent).toContain('+3'))
    await user.click(up)
    expect(gifts.vote).toHaveBeenLastCalledWith('n1', 0)
    await vi.waitFor(() => expect(group.textContent).toContain('+2'))
  })

  it('reports the note with a reason from the menu', async () => {
    gifts.report.mockResolvedValue({ ok: true })
    const user = userEvent.setup()
    await openNote(user)
    await user.click(screen.getByRole('button', { name: 'Report this note' }))
    await act(() => settle())
    await user.click(screen.getByRole('menuitem', { name: 'Mean or hurtful' }))
    expect(gifts.report).toHaveBeenCalledWith('n1', 'mean')
    expect(await screen.findByText(/^Thanks for telling us\./)).toBeTruthy()
  })

  it('says when the visitor’s network has started all the sessions it can', async () => {
    gifts.report.mockResolvedValue({
      ok: false,
      retryAt: Date.now() + 3_600_000,
      network: true,
    })
    const user = userEvent.setup()
    await openNote(user)
    await user.click(screen.getByRole('button', { name: 'Report this note' }))
    await act(() => settle())
    await user.click(screen.getByRole('menuitem', { name: 'Spam or an ad' }))
    expect(
      await screen.findByText(
        /^Too many new visits from this network today\. Try again in/,
      ),
    ).toBeTruthy()
  })

  it('offers to share a note people voted up', async () => {
    const user = userEvent.setup()
    await openNote(user)
    const page = `${window.location.origin}/n/Ab3dEf6hIj9k`
    const x = new URL(
      screen.getByRole('link', { name: 'Share on X' }).getAttribute('href')!,
    )
    expect(x.searchParams.get('url')).toBe(page)
    const reddit = new URL(
      screen
        .getByRole('link', { name: 'Share on Reddit' })
        .getAttribute('href')!,
    )
    expect(reddit.searchParams.get('url')).toBe(page)
  })

  it('asks for an upvote before a note can be shared', async () => {
    const user = userEvent.setup()
    await openNote(user, 0)
    expect(screen.getByText('Vote it up to share it.')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Share on X' })).toBeNull()
  })

  it('is all there for an agent, which can vote', async () => {
    gifts.vote.mockResolvedValue({ score: 3, myVote: 1 })
    const user = userEvent.setup()
    await openNote(user)
    const components = onPage()
    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`,
      ).toBeTruthy()
    }
    expect(components.map((entry) => entry.label)).toEqual([
      'Show note',
      'Rate this note',
      'Upvote',
      'Downvote',
      'Copy link',
      'Report this note',
      'Write a note',
      'Open another',
    ])
    const result = await agent.act({
      steps: [{ ref: 'Upvote', action: 'setPressed', args: [true] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(gifts.vote).toHaveBeenCalledWith('n1', 1)
  })
})

describe('writing a note', () => {
  it('says, before anything is written, that notes people vote up can be shared', async () => {
    const user = userEvent.setup()
    render(<SecretGift />)
    await user.click(
      await screen.findByRole('button', { name: 'Write a note' }),
    )
    expect(
      screen.getByText(
        /Notes people vote up can be shared publicly, on X or Reddit\./,
      ),
    ).toBeTruthy()
  })

  it('keeps Send pending until the note is saved, then waits for the check', async () => {
    let saved: (sent: Sent) => void = () => {}
    gifts.writeNote.mockReturnValue(
      new Promise<Sent>((resolve) => (saved = resolve)),
    )
    gifts.checkNote.mockResolvedValue({ status: 'approved' } satisfies Checked)
    const user = userEvent.setup()
    render(<SecretGift />)

    await user.click(
      await screen.findByRole('button', { name: 'Write a note' }),
    )
    await user.type(
      screen.getByRole('textbox', { name: 'Your note' }),
      'You are doing great.',
    )
    const send = screen.getByRole('button', { name: /Send/ })
    await user.click(send)
    expect(send.getAttribute('aria-busy')).toBe('true')
    await user.click(send)
    expect(gifts.writeNote).toHaveBeenCalledTimes(1)
    expect(gifts.writeNote).toHaveBeenCalledWith('You are doing great.')

    saved({ ok: true, status: 'pending', noteId: 'n1' as never, notesLeft: 2 })
    expect(
      await screen.findByRole('heading', { name: 'Reading your note…' }),
    ).toBeTruthy()
    expect(
      await screen.findByRole('heading', { name: 'Sent.' }, { timeout: 4000 }),
    ).toBeTruthy()
    expect(gifts.checkNote).toHaveBeenCalledWith('n1')
  })

  it('shows a problem with the note on the field, until it’s edited', async () => {
    gifts.writeNote.mockResolvedValue({
      ok: false,
      reason: 'link',
      notesLeft: 3,
    } satisfies Sent)
    const user = userEvent.setup()
    render(<SecretGift />)
    await user.click(
      await screen.findByRole('button', { name: 'Write a note' }),
    )
    const note = screen.getByRole('textbox', { name: 'Your note' })
    await user.type(note, 'See kindness.com')
    await user.click(screen.getByRole('button', { name: /Send/ }))
    await vi.waitFor(() =>
      expect(note.getAttribute('aria-invalid')).toBe('true'),
    )
    expect(
      screen.getByText('Notes can’t include links or web addresses.'),
    ).toBeTruthy()

    await user.type(note, '!')
    expect(note.hasAttribute('aria-invalid')).toBe(false)
  })

  it('says why it couldn’t send, below the field, without marking the note wrong', async () => {
    gifts.writeNote.mockResolvedValue({
      ok: false,
      reason: 'busy',
      retryAt: Date.now() + 60_000,
    } satisfies Sent)
    const user = userEvent.setup()
    render(<SecretGift />)
    await user.click(
      await screen.findByRole('button', { name: 'Write a note' }),
    )
    const note = screen.getByRole('textbox', { name: 'Your note' })
    await user.type(note, 'You are doing great.')
    await user.click(screen.getByRole('button', { name: /Send/ }))
    expect(
      await screen.findByText(
        /^Lots of notes are being sent right now\. Try again in/,
      ),
    ).toBeTruthy()
    expect(note.hasAttribute('aria-invalid')).toBe(false)
  })

  it('moves to “No notes left today” at the daily limit', async () => {
    gifts.writeNote.mockResolvedValue({
      ok: false,
      reason: 'limit',
      retryAt: Date.now() + 3_600_000,
    } satisfies Sent)
    const user = userEvent.setup()
    render(<SecretGift />)
    await user.click(
      await screen.findByRole('button', { name: 'Write a note' }),
    )
    await user.type(
      screen.getByRole('textbox', { name: 'Your note' }),
      'You are doing great.',
    )
    await user.click(screen.getByRole('button', { name: /Send/ }))
    expect(
      await screen.findByRole('heading', { name: 'No notes left today' }),
    ).toBeTruthy()
  })

  it('can be written and sent by an agent', async () => {
    gifts.writeNote.mockResolvedValue({
      ok: true,
      status: 'pending',
      noteId: 'n2' as never,
      notesLeft: 2,
    } satisfies Sent)
    gifts.checkNote.mockResolvedValue({ status: 'approved' } satisfies Checked)
    const user = userEvent.setup()
    render(<SecretGift />)
    await user.click(
      await screen.findByRole('button', { name: 'Write a note' }),
    )
    await act(() => settle())
    const labels = onPage().map((entry) => entry.label)
    expect(labels).toEqual(['Your note', 'Cancel', 'Send'])
    const result = await agent.act({
      steps: [
        { ref: 'Your note', action: 'setValue', args: ['Rest well.'] },
        { ref: 'Send', action: 'press' },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(gifts.writeNote).toHaveBeenCalledWith('Rest well.')
  })

  it('Cancel goes back without sending', async () => {
    const user = userEvent.setup()
    render(<SecretGift />)
    await user.click(
      await screen.findByRole('button', { name: 'Write a note' }),
    )
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(
      screen.getByRole('heading', { name: 'Someone left you a gift.' }),
    ).toBeTruthy()
    expect(gifts.writeNote).not.toHaveBeenCalled()
  })
})
