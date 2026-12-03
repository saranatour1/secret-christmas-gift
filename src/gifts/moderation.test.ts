// Tests for the backend's moderation rules, which are plain functions.
// They live here, not in convex/, so Convex doesn't try to deploy them.
import { describe, expect, it } from 'vite-plus/test'

import {
  HIDE_AT_SCORE,
  PULL_AT_REPORTS,
  dealableFor,
  hasLink,
  isShareable,
} from '../../convex/moderation'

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

  it('keeps dealing a note one visitor reported, and stops at enough reports', () => {
    const once = { ...liked, _id: 'once', reports: PULL_AT_REPORTS - 1 }
    const pulled = { ...liked, _id: 'pulled', reports: PULL_AT_REPORTS }
    expect(ids(dealableFor([once, pulled], 'me'))).toEqual(['once'])
  })

  it('never pulls the built-in sayings, however many reports', () => {
    const reportedSaying = { ...saying, reports: PULL_AT_REPORTS + 5 }
    expect(ids(dealableFor([reportedSaying], 'me'))).toEqual(['saying'])
  })

  it('skips notes the visitor reported, unless nothing else is left', () => {
    expect(ids(dealableFor([saying, liked], 'me', {}, ['liked']))).toEqual([
      'saying',
    ])
    expect(
      ids(dealableFor([saying, liked], 'me', {}, ['liked', 'saying'])),
    ).toEqual(['saying', 'liked'])
  })
})

describe('isShareable', () => {
  const approved = { _id: 'a', visitorId: 'writer', status: 'approved' }

  it('shares an approved note once it is voted up', () => {
    expect(isShareable({ ...approved, score: 1 })).toBe(true)
    expect(isShareable({ ...approved, score: 0 })).toBe(false)
    expect(isShareable({ ...approved })).toBe(false)
    expect(isShareable({ ...approved, score: -1 })).toBe(false)
  })

  it.each(['pending', 'needs_review', 'rejected', 'distress', undefined])(
    'never shares a written note that is %s',
    (status) => {
      expect(isShareable({ ...approved, status, score: 5 })).toBe(false)
    },
  )

  it('stops sharing a note once enough readers report it', () => {
    const liked = { ...approved, score: 3 }
    expect(isShareable({ ...liked, reports: PULL_AT_REPORTS - 1 })).toBe(true)
    expect(isShareable({ ...liked, reports: PULL_AT_REPORTS })).toBe(false)
  })

  it('shares a built-in saying once it is voted up', () => {
    expect(isShareable({ _id: 's', score: 1 })).toBe(true)
    expect(isShareable({ _id: 's', score: 0 })).toBe(false)
  })
})
