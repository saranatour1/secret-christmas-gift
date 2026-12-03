// @vitest-environment jsdom
// The page keeps its access token in localStorage, so a reload or another
// tab doesn't refresh it again: every refresh is a Worker request and a
// Convex mutation.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

const HOUR = 60 * 60

/** An unsigned access token that expires `seconds` from now. */
function token(seconds: number, sub = 'session') {
  const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '')
  const exp = Math.floor(Date.now() / 1000) + seconds
  return `${part({ alg: 'none' })}.${part({ sub, exp })}.`
}

/** The Worker's /auth routes, answering each request with `tokens`. */
function worker(accessToken: string | null) {
  const fetch = vi.fn((path: string) =>
    Promise.resolve(
      Response.json({
        tokens: accessToken ? { accessToken, userId: 'user' } : null,
        path,
      }),
    ),
  )
  vi.stubGlobal('fetch', fetch)
  return fetch
}

/** A fresh page load: the module starts over, localStorage stays. */
async function load() {
  vi.resetModules()
  return import('./client')
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('sessionToken', () => {
  it('refreshes once on the first visit, then uses the token it got', async () => {
    const fresh = token(HOUR)
    const fetch = worker(fresh)
    const { sessionToken } = await load()
    expect(await sessionToken()).toBe(fresh)
    expect(await sessionToken()).toBe(fresh)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0][0]).toBe('/auth/refresh')
  })

  it('makes no request on a reload while the token lasts', async () => {
    const fresh = token(HOUR)
    worker(fresh)
    await (await load()).sessionToken()

    const fetch = worker(token(HOUR, 'other'))
    const { sessionToken } = await load()
    expect(await sessionToken()).toBe(fresh)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('refreshes a kept token that is about to run out', async () => {
    worker(token(5))
    await (await load()).sessionToken()

    const next = token(HOUR, 'next')
    const fetch = worker(next)
    const { sessionToken } = await load()
    expect(await sessionToken()).toBe(next)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('keeps the token in memory where localStorage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError')
    })
    const fresh = token(HOUR)
    const fetch = worker(fresh)
    const { sessionToken } = await load()
    expect(await sessionToken()).toBe(fresh)
    expect(await sessionToken()).toBe(fresh)
    expect(fetch).toHaveBeenCalledTimes(1)
    vi.restoreAllMocks()
  })
})
