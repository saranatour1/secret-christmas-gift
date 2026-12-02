// Tests for drawing notes, run against the real Convex functions with
// convex-test. They live here, not in convex/, so Convex doesn't try to
// deploy them.
import aggregate from '@convex-dev/aggregate/test'
import rateLimiter from '@convex-dev/rate-limiter/test'
import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vite-plus/test'

import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import type { MutationCtx } from '../../convex/_generated/server'
import { SCAN, TRIES, drawNote, pool, syncPool } from '../../convex/draw'
import { messages } from '../../convex/messages'
import { HIDE_AT_SCORE } from '../../convex/moderation'
import schema from '../../convex/schema'

const modules = import.meta.glob('../../convex/**/*.ts')

type Test = ReturnType<typeof setup>

function setup() {
  const t = convexTest(schema, modules)
  aggregate.register(t)
  rateLimiter.register(t)
  return t
}

/** Adds `count` notes by `writer` (one of 1,000 writers when unset). */
async function addNotes(t: Test, count: number, writer?: string) {
  const ids: Array<Id<'notes'>> = []
  for (let from = 0; from < count; from += 1000) {
    const batch = await t.run(async (ctx) => {
      const added: Array<Id<'notes'>> = []
      for (let i = from; i < Math.min(count, from + 1000); i++) {
        const visitorId = writer ?? `writer-${i % 1000}`
        const id = await ctx.db.insert('notes', {
          text: `Note ${i}`,
          views: 0,
          score: 0,
          visitorId,
        })
        const note = await ctx.db.get(id)
        if (note) await syncPool(ctx, note)
        added.push(id)
      }
      return added
    })
    ids.push(...batch)
  }
  return ids
}

async function draw(t: Test, visitorId: string) {
  const note = await t.run((ctx) => drawNote(ctx, visitorId))
  if (!note) throw new Error('Nothing drawn')
  return note
}

async function drawMany(t: Test, visitorId: string, times: number) {
  const drawn: Array<Id<'notes'>> = []
  for (let i = 0; i < times; i++) drawn.push((await draw(t, visitorId))._id)
  return drawn
}

async function sayingIds(t: Test) {
  return t.run(async (ctx) => {
    const sayings = await ctx.db
      .query('notes')
      .withIndex('by_writer', (q) => q.eq('visitorId', undefined))
      .collect()
    return sayings.map((n) => n._id)
  })
}

/**
 * `ctx` with its reads counted: documents read from the app's tables, and
 * calls into components (the pool and the rate limiter), each of which reads
 * a few B-tree nodes.
 */
function counting(ctx: MutationCtx) {
  const reads = { documents: 0, componentCalls: 0 }
  const wrap = (query: object): object =>
    new Proxy(query, {
      get(target, prop) {
        const value: unknown = Reflect.get(target, prop)
        if (typeof value !== 'function') return value
        return (...args: Array<unknown>) => {
          const out: unknown = value.apply(target, args)
          if (prop === 'first' || prop === 'unique') {
            reads.documents += 1
            return out
          }
          if (prop === 'take' || prop === 'collect') {
            return (out as Promise<Array<unknown>>).then((docs) => {
              reads.documents += Math.max(1, docs.length)
              return docs
            })
          }
          return out instanceof Object && !(out instanceof Promise)
            ? wrap(out)
            : out
        }
      },
    })
  const db = new Proxy(ctx.db, {
    get(target, prop) {
      if (prop === 'get') {
        return (...args: Parameters<typeof target.get>) => {
          reads.documents += 1
          return target.get(...args)
        }
      }
      if (prop === 'query') {
        return (table: Parameters<typeof target.query>[0]) =>
          wrap(target.query(table))
      }
      const value: unknown = Reflect.get(target, prop)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
  const counted = new Proxy(ctx, {
    get(target, prop) {
      if (prop === 'db') return db
      if (prop === 'runQuery' || prop === 'runMutation') {
        reads.componentCalls += 1
      }
      const value: unknown = Reflect.get(target, prop)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
  return { ctx: counted, reads }
}

describe('drawNote', () => {
  it('gives every note once a round, and never the writer’s own', async () => {
    const t = setup()
    const others = await addNotes(t, 20, 'other')
    const mine = await addNotes(t, 3, 'me')
    const total = others.length + messages.length

    const first = await drawMany(t, 'me', total)
    expect(new Set(first).size).toBe(total)
    expect(first.filter((id) => mine.includes(id))).toEqual([])

    const second = await drawMany(t, 'me', total)
    expect(new Set(second).size).toBe(total)
    expect(second[0]).not.toBe(first.at(-1))
  })

  it('never starts a new round with the last note given', async () => {
    const t = setup()
    const drawn = await drawMany(t, 'me', messages.length * 6)
    for (let i = 1; i < drawn.length; i++) {
      expect(drawn[i]).not.toBe(drawn[i - 1])
    }
  })

  it('gives notes the visitor voted down only when there’s nothing else', async () => {
    const t = setup()
    await draw(t, 'me')
    const sayings = await sayingIds(t)
    const [liked, ...disliked] = sayings
    await t.run(async (ctx) => {
      for (const note of disliked) {
        await ctx.db.insert('votes', { visitorId: 'me', note, value: -1 })
      }
    })
    const drawn = await drawMany(t, 'me', 5)
    expect(drawn.slice(1)).toEqual([liked, liked, liked, liked])

    await t.run((ctx) =>
      ctx.db.insert('votes', { visitorId: 'me', note: liked, value: -1 }),
    )
    const rest = await drawMany(t, 'me', disliked.length)
    expect(new Set(rest)).toEqual(new Set(disliked))
  })

  it('stops giving out notes voted down to the threshold', async () => {
    const t = setup()
    const [hidden] = await addNotes(t, 1, 'other')
    await t.run(async (ctx) => {
      await ctx.db.patch(hidden, { score: HIDE_AT_SCORE })
      const note = await ctx.db.get(hidden)
      if (note) await syncPool(ctx, note)
    })
    const drawn = await drawMany(t, 'me', messages.length * 2)
    expect(drawn).not.toContain(hidden)
    expect(await t.run((ctx) => pool.count(ctx))).toBe(messages.length)
  })

  it('picks each note equally often', async () => {
    const t = setup()
    const visitors = 1200
    const counts = new Map<string, number>()
    for (let i = 0; i < visitors; i++) {
      const { _id } = await draw(t, `visitor-${i}`)
      counts.set(_id, (counts.get(_id) ?? 0) + 1)
    }
    const expected = visitors / messages.length
    expect(counts.size).toBe(messages.length)
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(expected * 0.6)
      expect(count).toBeLessThan(expected * 1.4)
    }
  })
})

describe('votes', () => {
  const visitor = { visitorId: 'me', localMidnight: Date.now() }

  it('counts votes on opened notes, and hides notes voted down far enough', async () => {
    const t = setup()
    const [note] = await addNotes(t, 1, 'other')
    await expect(
      t.mutation(api.gifts.vote, { visitorId: 'me', noteId: note, value: 1 }),
    ).rejects.toThrow('Only notes you have opened')

    for (let i = 0; i < -HIDE_AT_SCORE; i++) {
      const visitorId = `voter-${i}`
      await t.run(async (ctx) => {
        await ctx.db.insert('draws', { visitorId, note, round: 0 })
      })
      await t.mutation(api.gifts.vote, { visitorId, noteId: note, value: -1 })
    }
    const after = await t.run((ctx) => ctx.db.get(note))
    expect(after?.score).toBe(HIDE_AT_SCORE)
    expect(after?.inPool).toBe(false)

    await t.mutation(api.gifts.vote, {
      visitorId: 'voter-0',
      noteId: note,
      value: 0,
    })
    const back = await t.run((ctx) => ctx.db.get(note))
    expect(back?.inPool).toBe(true)
  })

  it('shows the visitor their own vote when a note comes round again', async () => {
    const t = setup()
    const opened = await t.mutation(api.gifts.openNext, visitor)
    if (opened.kind !== 'note') throw new Error('Expected a note')
    const voted = await t.mutation(api.gifts.vote, {
      visitorId: 'me',
      noteId: opened.id,
      value: 1,
    })
    expect(voted).toEqual({ score: 1, myVote: 1 })
    const rows = await t.run((ctx) => ctx.db.query('votes').collect())
    expect(rows).toHaveLength(1)
  })
})

describe('decks from before draws', () => {
  it('keep their notes and votes, as rows of their own', async () => {
    const t = setup()
    const [had, liked] = await addNotes(t, 2, 'other')
    await t.run(async (ctx) => {
      await ctx.db.insert('decks', {
        visitorId: 'me',
        upcoming: [{ message: 'old' }],
        seen: [{ note: had }],
        recent: [liked],
        votes: { [liked]: 1 },
      })
    })

    const voted = await t.mutation(api.gifts.vote, {
      visitorId: 'me',
      noteId: had,
      value: -1,
    })
    expect(voted.myVote).toBe(-1)

    const { deck, votes, draws } = await t.run(async (ctx) => ({
      deck: await ctx.db.query('decks').first(),
      votes: await ctx.db.query('votes').collect(),
      draws: await ctx.db.query('draws').collect(),
    }))
    expect(deck).toMatchObject({ round: 0, drawn: 2, lastNote: liked })
    expect(deck?.seen).toBeUndefined()
    expect(deck?.upcoming).toBeUndefined()
    expect(deck?.recent).toBeUndefined()
    expect(deck?.votes).toBeUndefined()
    expect(draws.map((d) => d.note).sort()).toEqual([had, liked].sort())
    expect(Object.fromEntries(votes.map((v) => [v.note, v.value]))).toEqual({
      [liked]: 1,
      [had]: -1,
    })

    const next = await draw(t, 'me')
    expect([had, liked]).not.toContain(next._id)
  })

  it('notes from before the pool join it as gifts are opened', async () => {
    const t = setup()
    await t.run(async (ctx) => {
      for (let i = 0; i < 150; i++) {
        await ctx.db.insert('notes', { text: `Old ${i}`, visitorId: 'old' })
      }
    })
    await draw(t, 'me')
    await draw(t, 'me')
    expect(await t.run((ctx) => pool.count(ctx))).toBe(150 + messages.length)
  })
})

describe('with 50,000 notes', () => {
  it(
    'draws without repeats or own notes, reading a bounded number of documents',
    async () => {
      const t = setup()
      const ids = await addNotes(t, 50_000)
      expect(ids).toHaveLength(50_000)
      expect(await t.run((ctx) => pool.count(ctx))).toBe(50_000)

      const writer = 'writer-7'
      const reads: Array<{ documents: number; componentCalls: number }> = []
      const drawn: Array<Id<'notes'>> = []
      for (let i = 0; i < 30; i++) {
        const note = await t.run(async (ctx) => {
          const counted = counting(ctx)
          const n = await drawNote(counted.ctx, writer)
          reads.push(counted.reads)
          return n
        })
        if (!note) throw new Error('Nothing drawn')
        expect(note.visitorId).not.toBe(writer)
        drawn.push(note._id)
      }
      expect(new Set(drawn).size).toBe(drawn.length)

      const candidates = 6 * (TRIES + SCAN)
      const maxDocuments = 4 + candidates * 4
      for (const r of reads) {
        expect(r.documents).toBeLessThanOrEqual(maxDocuments)
        expect(r.componentCalls).toBeLessThanOrEqual(4 + candidates)
      }
      const typical = reads.map((r) => r.documents).sort((a, b) => a - b)
      expect(typical[Math.floor(typical.length / 2)]).toBeLessThan(15)

      const opened = await t.mutation(api.gifts.openNext, {
        visitorId: writer,
        localMidnight: Date.now(),
      })
      expect(opened.kind).toBe('note')
      const deck = await t.run((ctx) =>
        ctx.db
          .query('decks')
          .withIndex('by_visitor', (q) => q.eq('visitorId', writer))
          .unique(),
      )
      expect(JSON.stringify(deck).length).toBeLessThan(400)
      console.log('reads per draw at 50k notes:', reads)
    },
    10 * 60 * 1000,
  )
})
