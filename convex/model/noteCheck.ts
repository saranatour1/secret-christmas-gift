// Runs the AI check on new notes. A note is saved as pending, checked in the
// background through a workpool with retries, and only an approved note is
// given out (see lib/moderation.ts). A check that keeps failing leaves the
// note at needs_review for a person, never approved. The rules are in
// lib/verdict.ts.
import { Workpool, vOnCompleteValidator } from '@convex-dev/workpool'
import { getServiceToken } from 'convex/server'
import { ConvexError, v } from 'convex/values'

import { components, internal } from '../_generated/api'
import type { Id } from '../_generated/dataModel'
import {
  internalAction,
  internalMutation,
  internalQuery,
  query,
} from '../_generated/server'
import type { MutationCtx, QueryCtx } from '../_generated/server'
import { messages } from '../lib/messages'
import { HIDE_AT_SCORE } from '../lib/moderation'
import { newSlug } from '../lib/slugs'
import { visitorOf } from '../lib/sessions'
import {
  JUDGES,
  JUDGE_QUESTIONS,
  MODELS,
  decide,
  vReason,
  vVerdict,
} from '../lib/verdict'
import type { Judge, Judgement, Model, Verdict } from '../lib/verdict'

const GATEWAY = 'https://ai-gateway.convex.dev/v1/chat/completions'
const DECISIONS = 'https://ai-gateway.convex.dev/alpha/decisions'

/** How long to wait for a judge before checking without it. */
const JUDGE_TIMEOUT = 15_000

/** How many approved notes to choose from when comforting a writer. */
const COMFORT_POOL = 50

const pool = new Workpool(components.noteCheckPool, {
  maxParallelism: 5,
  retryActionsByDefault: true,
  defaultRetryBehavior: { maxAttempts: 4, initialBackoffMs: 2000, base: 2 },
})

/**
 * Saves a new note as pending and queues its check. It's only given out once
 * it's approved, by the check or by a person (see review.ts).
 */
export async function submitNote(
  ctx: MutationCtx,
  note: { text: string; visitorId: string },
) {
  const noteId = await ctx.db.insert('notes', {
    ...note,
    views: 0,
    score: 0,
    status: 'pending',
    rand: Math.random(),
    slug: await newSlug(ctx),
  })
  await queueCheck(ctx, noteId)
  return noteId
}

/**
 * A kind note for a writer who seems to be struggling: an approved note
 * that isn't theirs, or one of the sayings. `seed` picks which.
 */
export async function comfortFor(
  ctx: QueryCtx,
  visitorId: string,
  seed: number,
) {
  const approved = await ctx.db
    .query('notes')
    .withIndex('by_status', (q) => q.eq('status', 'approved'))
    .take(COMFORT_POOL)
  const texts = [
    ...messages,
    ...approved
      .filter(
        (n) => n.visitorId !== visitorId && (n.score ?? 0) > HIDE_AT_SCORE,
      )
      .map((n) => n.text),
  ]
  return texts[Math.abs(Math.floor(seed)) % texts.length]
}

/**
 * Where the writer's own note is, for the page to show. A note from a writer
 * who seems to be struggling comes with a kind note for them.
 */
const status = query({
  args: { noteId: v.id('notes') },
  returns: v.union(
    v.object({
      status: v.union(
        v.literal('pending'),
        v.literal('approved'),
        v.literal('needs_review'),
      ),
    }),
    v.object({ status: v.literal('rejected'), reasons: v.array(vReason) }),
    v.object({ status: v.literal('distress'), comfort: v.string() }),
  ),
  handler: async (ctx, { noteId }) => {
    const visitorId = await visitorOf(ctx)
    const note = await ctx.db.get(noteId)
    if (!note || note.visitorId !== visitorId) {
      throw new ConvexError('That note is gone')
    }
    switch (note.status) {
      case 'rejected':
        return { status: 'rejected' as const, reasons: note.reasons ?? [] }
      case 'distress':
        return {
          status: 'distress' as const,
          comfort: await comfortFor(ctx, visitorId, seedOf(noteId)),
        }
      case 'pending':
      case 'needs_review':
        return { status: note.status }
      default:
        return { status: 'approved' as const }
    }
  },
})

/** Checks one pending note. Throws when a model fails, so it's retried. */
export const check = internalAction({
  args: { noteId: v.id('notes') },
  returns: v.union(vVerdict, v.null()),
  handler: async (ctx, { noteId }): Promise<Verdict | null> => {
    const text: string | null = await ctx.runQuery(
      internal.model.noteCheck.pendingText,
      { noteId },
    )
    if (text === null) return null
    return decide(text, MODELS.map(gatewayModel), JUDGES.map(gatewayJudge))
  },
})

export const pendingText = internalQuery({
  args: { noteId: v.id('notes') },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { noteId }) => {
    const note = await ctx.db.get(noteId)
    return note?.status === 'pending' ? note.text : null
  },
})

/**
 * Saves a check's verdict. A check that failed after its retries, or was
 * canceled, leaves the note for a person to review (see review.ts). A note
 * from a writer in distress is never given out, and its words aren't kept.
 */
export const checked = internalMutation({
  args: vOnCompleteValidator(v.object({ noteId: v.id('notes') })),
  returns: v.null(),
  handler: async (ctx, { context, result }) => {
    const note = await ctx.db.get(context.noteId)
    if (note?.status !== 'pending') return null
    const verdict: Verdict =
      result.kind === 'success' && result.returnValue
        ? (result.returnValue as Verdict)
        : { status: 'needs_review', reasons: [] }
    await ctx.db.patch(
      note._id,
      verdict.status === 'distress'
        ? { status: 'distress', reasons: [], text: '' }
        : { status: verdict.status, reasons: verdict.reasons },
    )
    return null
  },
})

/**
 * Queues a check for notes written before checks existed. They aren't given
 * out until they pass. Run from the dashboard or with
 * `npx convex run model/noteCheck:checkOlderNotes` until it returns 0.
 */
export const checkOlderNotes = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const older = await ctx.db
      .query('notes')
      .withIndex('by_status', (q) => q.eq('status', undefined))
      .take(200)
    const written = older.filter((n) => n.visitorId !== undefined)
    for (const note of written) {
      await ctx.db.patch(note._id, { status: 'pending' })
      await queueCheck(ctx, note._id)
    }
    return written.length
  },
})

function queueCheck(ctx: MutationCtx, noteId: Id<'notes'>) {
  return pool.enqueueAction(
    ctx,
    internal.model.noteCheck.check,
    { noteId },
    { onComplete: internal.model.noteCheck.checked, context: { noteId } },
  )
}

/**
 * A model on the Convex AI Gateway. Only zero-data-retention endpoints that
 * don't collect data are used, since notes can be about someone's worst day.
 */
function gatewayModel(model: string): Model {
  return async ({ system, user }) => {
    const response = await fetch(GATEWAY, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${await getServiceToken('ai-gateway')}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 100,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        provider: { zdr: true, data_collection: 'deny' },
      }),
    })
    if (!response.ok) {
      throw new Error(`${model} failed with HTTP ${response.status}`)
    }
    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>
    }
    const content = body.choices?.[0]?.message?.content
    if (typeof content !== 'string') throw new Error(`${model} sent no reply`)
    return content
  }
}

/**
 * A Decisions model on the Convex AI Gateway, such as Jev. The note goes in
 * as data in `state`. Decisions is in alpha, so an answer that isn't the
 * shape asked for counts as a failure.
 */
function gatewayJudge(model: string): Judge {
  return async (text) => {
    const response = await fetch(DECISIONS, {
      method: 'POST',
      signal: AbortSignal.timeout(JUDGE_TIMEOUT),
      headers: {
        authorization: `Bearer ${await getServiceToken('ai-gateway')}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        state: { note: text },
        questions: JUDGE_QUESTIONS,
        provider: { zdr: true, data_collection: 'deny' },
      }),
    })
    if (!response.ok) {
      throw new Error(`${model} failed with HTTP ${response.status}`)
    }
    const body = (await response.json()) as {
      answers?: Partial<Record<keyof Judgement, { noul?: unknown }>>
    }
    const noul = (key: keyof Judgement) => {
      const value = body.answers?.[key]?.noul
      if (typeof value !== 'number' || !(value >= 0 && value <= 1)) {
        throw new Error(`${model} sent no answer for ${key}`)
      }
      return value
    }
    return { genuine: noul('genuine'), kind: noul('kind') }
  }
}

/** A number from a note's ID, so the same note gets the same kind note. */
function seedOf(noteId: string) {
  let seed = 0
  for (const char of noteId) seed = (seed * 31 + char.charCodeAt(0)) | 0
  return seed
}

/** The public functions, registered where api/noteCheck.ts re-exports them. */
export const noteCheckApi = { status }
