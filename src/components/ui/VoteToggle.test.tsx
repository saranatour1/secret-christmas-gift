// @vitest-environment jsdom
import '../../test/dom'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vite-plus/test'

import { IconToggle } from './IconToggle'
import { VoteToggle } from './VoteToggle'
import type { Vote } from './VoteToggle'
import { EyeIcon } from './icons'

/** VoteToggle as the page uses it: the vote kept in state. */
function Votes({ onVote }: { onVote: (vote: Vote) => void }) {
  const [vote, setVote] = useState<Vote>(0)
  return (
    <VoteToggle
      vote={vote}
      score={2 + vote}
      onVote={(next) => {
        setVote(next)
        onVote(next)
      }}
    />
  )
}

describe('VoteToggle', () => {
  it('names the group and both votes, and shows the score', async () => {
    render(<Votes onVote={() => {}} />)
    const group = screen.getByRole('group', { name: 'Rate this note' })
    const up = await screen.findByRole('button', { name: 'Upvote' })
    const down = await screen.findByRole('button', { name: 'Downvote' })
    expect(group.contains(up) && group.contains(down)).toBe(true)
    expect(up.getAttribute('aria-pressed')).toBe('false')
    expect(down.getAttribute('aria-pressed')).toBe('false')
    expect(group.textContent).toContain('+2')
  })

  it('shows a score of 0, and none below it', () => {
    const { rerender } = render(
      <VoteToggle vote={0} score={0} onVote={() => {}} />,
    )
    const group = screen.getByRole('group', { name: 'Rate this note' })
    expect(group.textContent).toContain('Score 0')
    rerender(<VoteToggle vote={-1} score={-2} onVote={() => {}} />)
    expect(group.textContent).not.toMatch(/Score|\d/)
  })

  it('votes up, takes it back, and switches to down', async () => {
    const onVote = vi.fn()
    const user = userEvent.setup()
    render(<Votes onVote={onVote} />)
    const up = await screen.findByRole('button', { name: 'Upvote' })
    const down = screen.getByRole('button', { name: 'Downvote' })

    await user.click(up)
    expect(up.getAttribute('aria-pressed')).toBe('true')
    await user.click(up)
    expect(up.getAttribute('aria-pressed')).toBe('false')
    await user.click(down)
    expect(down.getAttribute('aria-pressed')).toBe('true')
    expect(onVote.mock.calls).toEqual([[1], [0], [-1]])
  })

  it('is one tab stop, with the arrow keys and Space inside it', async () => {
    const onVote = vi.fn()
    const user = userEvent.setup()
    render(
      <>
        <Votes onVote={onVote} />
        <button type="button">After</button>
      </>,
    )
    const up = await screen.findByRole('button', { name: 'Upvote' })
    await user.tab()
    expect(document.activeElement).toBe(up)
    await user.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Downvote' }),
    )
    await user.keyboard(' ')
    expect(onVote).toHaveBeenLastCalledWith(-1)
    await user.tab()
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'After' }),
    )
  })
})

describe('IconToggle', () => {
  it('is named by its label, the same pressed or not', async () => {
    const user = userEvent.setup()
    render(<IconToggle label="Show note" icon={<EyeIcon />} />)
    const toggle = await screen.findByRole('button', { name: 'Show note' })
    await user.click(toggle)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(
      screen
        .getByRole('button', { name: 'Show note' })
        .hasAttribute('data-pressed'),
    ).toBe(true)
  })
})
