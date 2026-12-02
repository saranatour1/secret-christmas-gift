// @vitest-environment jsdom
import '../../test/dom'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vite-plus/test'

import { Button } from './Button'

describe('Button', () => {
  it('is a native button named by its text, in the cozy style', () => {
    render(
      <>
        <Button>Write a note</Button>
        <Button variant="primary" grow>
          Open another
        </Button>
      </>,
    )
    const plain = screen.getByRole('button', { name: 'Write a note' })
    expect(plain.tagName).toBe('BUTTON')
    expect(plain.getAttribute('type')).toBe('button')
    expect(plain.getAttribute('data-slot')).toBe('button')
    expect(plain.className).toBe('btn')
    expect(plain.hasAttribute('aria-disabled')).toBe(false)

    const primary = screen.getByRole('button', { name: 'Open another' })
    expect(primary.className).toBe('btn btn-primary flex-1')
  })

  it('stays pending and ignores more presses until its action finishes', async () => {
    let finish = () => {}
    const action = vi.fn(
      () => new Promise<void>((resolve) => (finish = resolve)),
    )
    render(
      <Button onClick={action}>
        <span data-show="idle">Send</span>
        <span data-show="pending">Sending…</span>
      </Button>,
    )
    const user = userEvent.setup()
    const button = screen.getByRole('button', { name: /Send/ })

    await user.click(button)
    expect(button.hasAttribute('data-pending')).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(document.activeElement).toBe(button)

    await user.click(button)
    expect(action).toHaveBeenCalledTimes(1)

    finish()
    await vi.waitFor(() =>
      expect(button.hasAttribute('data-pending')).toBe(false),
    )
  })
})
