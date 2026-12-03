import { ConvexError } from 'convex/values'
import type { Value } from 'convex/values'
import { isRateLimitError } from '@convex-dev/rate-limiter'
import { AuthClient, InMemoryStorage } from '@convex-dev/auth/browser'
import { isTokenExpiring } from '@convex-dev/auth/ssr'
import type { AuthSessionResponse } from '@convex-dev/auth/ssr'

// The page's half of anonymous sessions: an access token for Convex, from
// the Worker's /auth routes (see session/server.ts). Convex Auth's client
// keeps it and refreshes it from the session cookie; a visitor without a
// session, or whose session ended, gets a new one.
//
// The token lasts an hour (see convex/sessions.ts) and is kept in
// localStorage, so reloads and other tabs use it instead of each refreshing:
// every refresh is a Worker request and a Convex mutation. The refresh token
// never leaves its httpOnly cookie.

/** Where the browser kept its random visitor ID, before sessions. */
const LEGACY_KEY = 'secret-gift-visitor'

let auth: AuthClient | undefined
let pending: Promise<string | null> | undefined

function client() {
  auth ??= new AuthClient({
    mode: 'ssr',
    storage: tokenStorage(),
    storageNamespace: 'secret-gift',
    authApi: {
      refreshSession: () => post('/auth/refresh'),
      signOut: () => Promise.resolve(),
    },
  })
  return auth
}

/**
 * A current access token, or null when no session can be had. Throws the
 * rate limiter's error while too many sessions are being started.
 */
export function sessionToken() {
  pending ??= freshToken().finally(() => (pending = undefined))
  return pending
}

/**
 * Runs `call` as the visitor. When Convex says their session is gone, they
 * get a new one and it runs once more.
 */
export async function asVisitor<T>(
  setAuth: (token: string) => void,
  call: () => Promise<T>,
): Promise<T> {
  for (let tries = 1; ; tries++) {
    const token = await sessionToken()
    if (!token) throw new Error('No session')
    setAuth(token)
    try {
      return await call()
    } catch (error) {
      if (tries > 1 || !isNoSession(error)) throw error
      await client().signOut()
    }
  }
}

async function freshToken() {
  try {
    const session = client()
    await session.init()
    const token = session.getAccessToken()
    if (token && !isTokenExpiring(token)) return token
    const refreshed = await session.fetchAccessToken({
      forceRefreshToken: true,
    })
    if (refreshed) return refreshed
    const started = await post('/auth/session', {
      legacyVisitorId: legacyId(),
    })
    if (!started) return null
    await session.setSession(started)
    forgetLegacyId()
    return started.accessToken
  } catch (error) {
    if (isRateLimitError(error)) throw error
    return null
  }
}

async function post(path: string, body: object = {}) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const { tokens, limited } = (await response.json()) as AuthSessionResponse & {
    limited?: Value
  }
  if (limited) throw new ConvexError(limited)
  return tokens
}

function isNoSession(error: unknown) {
  return (
    error instanceof ConvexError &&
    typeof error.data === 'object' &&
    error.data !== null &&
    'kind' in error.data &&
    error.data.kind === 'NoSession'
  )
}

/** localStorage, or memory where the browser won't let the page write it. */
function tokenStorage() {
  try {
    const local = window.localStorage
    local.setItem(`${LEGACY_KEY}-probe`, '1')
    local.removeItem(`${LEGACY_KEY}-probe`)
    return local
  } catch {
    return new InMemoryStorage()
  }
}

function legacyId() {
  try {
    return localStorage.getItem(LEGACY_KEY) ?? undefined
  } catch {
    return undefined
  }
}

function forgetLegacyId() {
  try {
    localStorage.removeItem(LEGACY_KEY)
  } catch {
    // Storage is blocked, so there's nothing to forget.
  }
}
