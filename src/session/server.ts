import { ConvexError } from 'convex/values'
import { isRateLimitError } from '@convex-dev/rate-limiter'
import { ConvexHttpClient } from 'convex/browser'
import {
  httpCookies,
  isTrustedOrigin,
  makeSlimBundle,
  refreshHandler,
  writeAuthCookies,
} from '@convex-dev/auth/ssr'
import type { AuthSessionResponse } from '@convex-dev/auth/ssr'

import { api } from '../../convex/_generated/api'

// The Worker's half of anonymous sessions. It starts a visitor's session,
// passing Convex their IP address from Cloudflare for its per-network rate
// limit, and refreshes it. The refresh token stays in an httpOnly cookie; the
// page only ever holds the short-lived access token.

const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined
const cookieOptions = { secure: !import.meta.env.DEV }

function reply(status: number, extra: Record<string, unknown> = {}) {
  return Response.json({ tokens: null, ...extra }, { status })
}

/** Refreshes the session in the visitor's cookie. */
export const refresh = convexUrl
  ? refreshHandler({
      convexUrl,
      refreshSession: api.auth.refreshSession,
      cookieOptions,
    })
  : () => Promise.resolve(reply(503))

/**
 * Starts a new anonymous session. The body may carry the random ID the
 * browser used before sessions, so Convex can give that visitor their deck
 * back: see convex/users.ts. While too many sessions are being started, it
 * replies 429 with the rate limiter's error as `limited`.
 */
export async function start(request: Request) {
  const key = process.env.SESSION_MINT_KEY
  if (!convexUrl || !key) {
    console.error(
      'Sessions are off: the Worker has no',
      convexUrl ? 'SESSION_MINT_KEY secret' : 'VITE_CONVEX_URL at build time',
    )
    return reply(503)
  }
  if (!isTrustedOrigin(request)) return reply(403)

  const body: unknown = await request.json().catch(() => ({}))
  const legacy =
    typeof body === 'object' && body !== null && 'legacyVisitorId' in body
      ? body.legacyVisitorId
      : undefined
  try {
    const { tokens } = await new ConvexHttpClient(convexUrl).mutation(
      api.auth.signInAnonymously,
      {
        key,
        ip: request.headers.get('cf-connecting-ip') ?? undefined,
        legacyVisitorId: typeof legacy === 'string' ? legacy : undefined,
      },
    )
    const cookies = httpCookies(request)
    await writeAuthCookies(cookies, tokens, cookieOptions)
    const response = Response.json({
      tokens: makeSlimBundle(tokens),
    } satisfies AuthSessionResponse)
    cookies.applyTo(response.headers)
    return response
  } catch (error) {
    if (isRateLimitError(error)) return reply(429, { limited: error.data })
    if (error instanceof ConvexError) return reply(503)
    throw error
  }
}
