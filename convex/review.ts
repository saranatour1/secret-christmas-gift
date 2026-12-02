// A person's say on the AI check (see noteCheck.ts) and on readers' reports
// (see gifts.ts `report`). The AI decides the clear cases; a person decides
// the notes it was unsure about, can overturn its rejections, and decides on
// notes readers reported. Reviewers work in the Convex dashboard: these are
// internal functions, so only people with access to the deployment can run
// them.
//
// 1. Run `review:queue` from the Functions page to see what's waiting.
// 2. Run `review:approve` or `review:reject` with a note's `noteId`.
//
// Changing a note's `status` in the Data page works too; these also record
// when a person decided, so a rejection they agreed with leaves the queue.
import { ConvexError, v } from 'convex/values'

import type { Doc, Id } from './_generated/dataModel'
import { internalMutation, internalQuery } from './_generated/server'
import type { MutationCtx } from './_generated/server'
import { PULL_AT_REPORTS, vReportReason } from './moderation'
import { vReason } from './verdict'

/** How many notes of each kind the queue shows at once. */
const QUEUE_SIZE = 50

const vQueued = v.object({
  noteId: v.id('notes'),
  text: v.string(),
  writtenAt: v.number(),
  reasons: v.array(vReason),
})

const vReported = v.object({
  noteId: v.id('notes'),
  text: v.string(),
  writtenAt: v.number(),
  /** How many visitors reported it, and why. */
  reports: v.number(),
  reportReasons: v.array(vReportReason),
  /** Whether enough visitors reported it that it's no longer given out. */
  pulled: v.boolean(),
})

/**
 * What's waiting for a person: notes the AI was unsure about, oldest first;
 * notes the AI rejected that no person has looked at, newest first; and
 * notes readers reported, most reported first.
 */
export const queue = internalQuery({
  args: {},
  returns: v.object({
    unsure: v.array(vQueued),
    rejected: v.array(vQueued),
    reported: v.array(vReported),
  }),
  handler: async (ctx) => {
    const unsure = await ctx.db
      .query('notes')
      .withIndex('by_status', (q) => q.eq('status', 'needs_review'))
      .take(QUEUE_SIZE)
    const rejected = await ctx.db
      .query('notes')
      .withIndex('by_status', (q) => q.eq('status', 'rejected'))
      .order('desc')
      .filter((q) => q.eq(q.field('reviewedAt'), undefined))
      .take(QUEUE_SIZE)
    const reported = await ctx.db
      .query('notes')
      .withIndex('by_reports', (q) => q.gt('reports', 0))
      .order('desc')
      .take(QUEUE_SIZE)
    return {
      unsure: unsure.map(queued),
      rejected: rejected.map(queued),
      reported: reported.map((note) => {
        const reports = note.reports ?? 0
        return {
          noteId: note._id,
          text: note.text,
          writtenAt: note._creationTime,
          reports,
          reportReasons: note.reportReasons ?? [],
          pulled: reports >= PULL_AT_REPORTS,
        }
      }),
    }
  },
})

/**
 * Approves a note: it's given out from now on, and its reports are cleared.
 * Works on a note the AI was unsure about, one it rejected, one readers
 * reported, or one a person rejected before.
 */
export const approve = internalMutation({
  args: { noteId: v.id('notes') },
  returns: v.null(),
  handler: async (ctx, { noteId }) => {
    await reviewable(ctx, noteId)
    await ctx.db.patch(noteId, {
      status: 'approved',
      reasons: [],
      reports: undefined,
      reportReasons: undefined,
      reviewedAt: Date.now(),
    })
    return null
  },
})

/**
 * Rejects a note: it's never given out, and its reports are cleared.
 * `reasons` say why, for the writer when they check on it; leave them out to
 * keep the AI's.
 */
export const reject = internalMutation({
  args: { noteId: v.id('notes'), reasons: v.optional(v.array(vReason)) },
  returns: v.null(),
  handler: async (ctx, { noteId, reasons }) => {
    const note = await reviewable(ctx, noteId)
    await ctx.db.patch(noteId, {
      status: 'rejected',
      reasons: reasons ?? note.reasons ?? [],
      reports: undefined,
      reportReasons: undefined,
      reviewedAt: Date.now(),
    })
    return null
  },
})

/**
 * A note a person can decide on: one someone wrote, whose check has
 * finished. A distressed writer's words aren't kept, so theirs can't be.
 */
async function reviewable(ctx: MutationCtx, noteId: Id<'notes'>) {
  const note = await ctx.db.get(noteId)
  if (!note) throw new ConvexError('That note is gone')
  if (note.visitorId === undefined) {
    throw new ConvexError('The built-in sayings are always given out')
  }
  if (note.status === 'pending') {
    throw new ConvexError('The AI check is still reading this note')
  }
  if (note.status === 'distress') {
    throw new ConvexError(
      'This writer seemed to be struggling; their words weren’t kept',
    )
  }
  return note
}

function queued(note: Doc<'notes'>) {
  return {
    noteId: note._id,
    text: note.text,
    writtenAt: note._creationTime,
    reasons: note.reasons ?? [],
  }
}
