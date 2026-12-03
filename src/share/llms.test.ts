import { describe, expect, it } from 'vite-plus/test'

import {
  GIFTS_PER_DAY,
  NOTES_PER_DAY,
  NOTE_MAX_LENGTH,
} from '../../convex/lib/daily'
import { llmsTxt } from './llms'

describe('llms.txt', () => {
  const text = llmsTxt('https://secrets.428.lol')

  it('starts with the site name and a summary, as llmstxt.org lays out', () => {
    const [title, blank, summary] = text.split('\n')
    expect(title).toBe('# Secret Christmas Gift')
    expect(blank).toBe('')
    expect(summary).toMatch(/^> \S/)
  })

  it('links to the site it was served from', () => {
    expect(text).toContain('](https://secrets.428.lol/)')
    expect(llmsTxt('https://staging.secrets.428.lol')).toContain(
      '](https://staging.secrets.428.lol/)',
    )
  })

  it('states the limits the backend enforces', () => {
    expect(text).toContain(`open ${GIFTS_PER_DAY} gifts`)
    expect(text).toContain(`write ${NOTES_PER_DAY} notes`)
    expect(text).toContain(`up to ${NOTE_MAX_LENGTH} characters`)
  })
})
