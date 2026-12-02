// @vitest-environment jsdom
import '../../test/dom'

import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { settle } from '@ui-sdk/core/testing'
import { describe, expect, it, vi } from 'vite-plus/test'

import { ReportMenu } from './ReportMenu'

const REASONS = [
  'Mean or hurtful',
  'About a real person',
  'Spam or an ad',
  'Something else',
]

async function open(user: ReturnType<typeof userEvent.setup>) {
  const trigger = screen.getByRole('button', { name: 'Report this note' })
  trigger.focus()
  await user.keyboard('{Enter}')
  await act(() => settle())
  return trigger
}

describe('ReportMenu', () => {
  it('opens a menu of reasons from the keyboard', async () => {
    const user = userEvent.setup()
    render(<ReportMenu onReport={() => Promise.resolve(null)} />)
    await open(user)
    const menu = screen.getByRole('menu')
    expect(
      screen.getByRole('group', { name: 'What’s wrong with it?' }),
    ).toBeTruthy()
    expect(
      screen.getAllByRole('menuitem').map((item) => item.textContent),
    ).toEqual(REASONS)
    expect(menu.contains(document.activeElement)).toBe(true)
  })

  it('sends the reason, then thanks the reader where focus lands', async () => {
    let answer: (problem: string | null) => void = () => {}
    const onReport = vi.fn(
      () => new Promise<string | null>((resolve) => (answer = resolve)),
    )
    const user = userEvent.setup()
    render(<ReportMenu onReport={onReport} />)
    await open(user)

    await user.keyboard('{ArrowDown}{Enter}')
    expect(onReport).toHaveBeenCalledWith('personal_details')
    const item = screen.getByRole('menuitem', { name: 'About a real person' })
    expect(item.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByRole('menu')).toBeTruthy()

    await act(async () => {
      answer(null)
      await settle()
    })
    await vi.waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Report this note' })).toBe(
        null,
      ),
    )
    expect(document.activeElement?.textContent).toMatch(
      /^Thanks for telling us\./,
    )
  })

  it('keeps the link and says why when a report can’t be sent', async () => {
    const user = userEvent.setup()
    render(
      <ReportMenu onReport={() => Promise.resolve('Try again tomorrow.')} />,
    )
    const trigger = await open(user)
    await user.keyboard('{Enter}')
    await act(() => settle())
    expect(await screen.findByText('Try again tomorrow.')).toBeTruthy()
    expect(screen.queryByRole('menu')).toBe(null)
    expect(document.activeElement).toBe(trigger)
  })

  it('closes on Escape without reporting, back on the link', async () => {
    const onReport = vi.fn(() => Promise.resolve(null))
    const user = userEvent.setup()
    render(<ReportMenu onReport={onReport} />)
    const trigger = await open(user)
    await user.keyboard('{Escape}')
    await act(() => settle())
    expect(screen.queryByRole('menu')).toBe(null)
    expect(document.activeElement).toBe(trigger)
    expect(onReport).not.toHaveBeenCalled()
  })
})
