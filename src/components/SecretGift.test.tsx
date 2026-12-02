// @vitest-environment jsdom
// The page, with Convex stubbed out: what a visitor can press and where it
// takes them. The gift functions are replaced by ones each test controls.
import '../test/dom'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

describe('writing a note', () => {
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
