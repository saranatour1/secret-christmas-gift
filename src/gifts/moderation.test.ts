// Tests for the backend's moderation rules, which are plain functions.
// They live here, not in convex/, so Convex doesn't try to deploy them.
import { describe, expect, it } from 'vite-plus/test'

import { HIDE_AT_SCORE, hasLink, isDrawable } from '../../convex/moderation'

describe('hasLink', () => {
  it.each([
    'Visit https://example.com',
    'see http://x.io for more',
    'go to www.something',
    'my site is kindness.com',
    'Check out GIFTS.SHOP.XYZ',
    'free stuff at bit.ly/abc',
  ])('finds a link in %j', (text) => {
    expect(hasLink(text)).toBe(true)
  })

  it.each([
    "You're doing great. Really, you are.",
    'Rest counts as progress too.',
    'Take a breath... you are fine.',
    'e.g. hot cocoa, warm socks.',
    'I learned Node.js this year and so can you',
  ])('leaves %j alone', (text) => {
    expect(hasLink(text)).toBe(false)
  })
})

describe('isDrawable', () => {
  it('gives out notes above the threshold', () => {
    expect(isDrawable({ visitorId: 'other', score: 4 })).toBe(true)
    expect(isDrawable({ visitorId: 'other', score: HIDE_AT_SCORE + 1 })).toBe(
      true,
    )
    expect(isDrawable({ visitorId: 'other' })).toBe(true)
  })

  it('stops giving out a note voted down to the threshold', () => {
    expect(isDrawable({ visitorId: 'other', score: HIDE_AT_SCORE })).toBe(false)
  })

  it('never hides the built-in sayings', () => {
    expect(isDrawable({ score: -10 })).toBe(true)
  })
})
