// Tests for the backend's moderation rules, which are plain functions.
// They live here, not in convex/, so Convex doesn't try to deploy them.
import { describe, expect, it } from 'vite-plus/test'

import { HIDE_AT_SCORE, dealableFor, hasLink } from '../../convex/moderation'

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

describe('dealableFor', () => {
  const saying = { _id: 'saying', score: -10 }
  const mine = { _id: 'mine', visitorId: 'me', score: 5, status: 'approved' }
  const liked = {
    _id: 'liked',
    visitorId: 'other',
    score: 4,
    status: 'approved',
  }
  const disliked = {
    _id: 'disliked',
    visitorId: 'other',
    score: HIDE_AT_SCORE,
    status: 'approved',
  }
  const borderline = {
    _id: 'borderline',
    visitorId: 'other',
    score: HIDE_AT_SCORE + 1,
    status: 'approved',
  }

  const ids = (notes: Array<{ _id: string }>) => notes.map((n) => n._id)

  it('never deals a visitor their own note', () => {
    expect(ids(dealableFor([mine, liked], 'me'))).toEqual(['liked'])
  })

  it('stops dealing a note voted down to the threshold', () => {
    expect(ids(dealableFor([liked, disliked, borderline], 'me'))).toEqual([
      'liked',
      'borderline',
    ])
  })

  it.each(['pending', 'rejected', 'needs_review', 'distress', undefined])(
    'never deals a written note whose check is %s',
    (status) => {
      const note = { _id: 'note', visitorId: 'other', score: 9, status }
      expect(ids(dealableFor([note, liked], 'me'))).toEqual(['liked'])
    },
  )

  it('never hides the built-in sayings', () => {
    expect(ids(dealableFor([saying], 'me'))).toEqual(['saying'])
  })

  it('skips notes the visitor voted down themselves', () => {
    expect(
      ids(dealableFor([saying, liked], 'me', { liked: -1, saying: 1 })),
    ).toEqual(['saying'])
  })

  it('still deals something when the visitor has voted everything down', () => {
    expect(
      ids(dealableFor([saying, liked], 'me', { liked: -1, saying: -1 })),
    ).toEqual(['saying', 'liked'])
  })
})
