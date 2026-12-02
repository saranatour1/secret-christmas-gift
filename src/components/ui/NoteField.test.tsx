// @vitest-environment jsdom
import '../../test/dom'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vite-plus/test'

import { NoteField } from './NoteField'

/** The ids an element's aria-describedby points at, as their text. */
function descriptionOf(element: HTMLElement) {
  return (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
}

function Draft({ error }: { error?: string }) {
  const [value, setValue] = useState('')
  return (
    <NoteField value={value} onValueChange={setValue} max={280} error={error} />
  )
}

describe('NoteField', () => {
  it('is a textarea named "Your note", described by its count', async () => {
    const user = userEvent.setup()
    render(<Draft />)
    const note = screen.getByRole('textbox', { name: 'Your note' })
    expect(note.tagName).toBe('TEXTAREA')
    expect(note.getAttribute('maxlength')).toBe('280')
    expect(note.hasAttribute('aria-invalid')).toBe(false)
    expect(descriptionOf(note)).toContain('0 of 280 characters')

    await user.type(note, 'Rest well.')
    expect(descriptionOf(note)).toContain('10 of 280 characters')
  })

  it('shows what’s wrong with the note on the field itself', () => {
    render(<Draft error="Notes can’t include links or web addresses." />)
    const note = screen.getByRole('textbox', { name: 'Your note' })
    expect(note.getAttribute('aria-invalid')).toBe('true')
    expect(descriptionOf(note)).toContain(
      'Notes can’t include links or web addresses.',
    )
  })
})
