import { ConvexError, v } from 'convex/values'
import { setupConvexAuth } from '@convex-dev/auth/server'

import { components, internal } from './_generated/api'
import { rateLimiter } from './limits'
import {
  ACCESS_TOKEN_TTL,
  SESSION_IDLE_TIMEOUT,
  SESSION_MAX_LIFETIME,
} from './sessions'
import { returningUser } from './users'

/**
 * Anonymous sessions. Visitors never sign in with anything: the site's Worker
 * mints them a session (see src/routes/auth), and the session's user is who
 * they are. A new session from an IP address that started one before goes to
 * the same user, so a visitor who clears their browser's data is still
 * themselves. Access tokens last an hour and are refreshed from an httpOnly
 * cookie; a session ends 30 days after it started, or after a week unused.
 */
const auth = setupConvexAuth({
  component: components.auth,
  accessTokenTtlSeconds: ACCESS_TOKEN_TTL,
  refreshInactivityTimeoutSeconds: SESSION_IDLE_TIMEOUT,
  sessionMaxLifetimeSeconds: SESSION_MAX_LIFETIME,
})

export const { signOut, refreshSession, isAuthenticated } = auth

/**
 * Convex Auth 2.1 has an anonymous sign-in method but doesn't export it yet,
 * so this is the same method, bound to the core the documented way. Unlike
 * the package's, only the site's Worker can use it: it has to present
 * SESSION_MINT_KEY, which is how the visitor's network (CF-Connecting-IP)
 * reaches the session without the browser being able to choose it.
 */
type Profile = { ipHash?: string; legacyVisitorId?: string }

type Callbacks = Parameters<typeof auth.bindMethod<'anonymous', Profile>>[0]

const createUser: Callbacks['createUser'] = internal.users.createAnonymous

const { authMutation } = auth.bindMethod({ name: 'anonymous', createUser })

const signedIn = v.object({
  status: v.literal('complete'),
  tokens: v.object({
    accessToken: v.string(),
    refreshToken: v.string(),
    refreshTokenExpiresAt: v.number(),
    userId: v.string(),
  }),
})

export const signInAnonymously = authMutation({
  args: {
    key: v.string(),
    ip: v.optional(v.string()),
    legacyVisitorId: v.optional(v.string()),
  },
  returns: signedIn,
  handler: async (ctx, { key, ip, legacyVisitorId }) => {
    const mintKey = process.env.SESSION_MINT_KEY
    const salt = process.env.IP_HASH_SALT
    if (!mintKey || !salt) {
      // Names the environment variables to set on this deployment, so the
      // logs say what's missing. Never their values.
      const missing = [
        ...(mintKey ? [] : ['SESSION_MINT_KEY']),
        ...(salt ? [] : ['IP_HASH_SALT']),
      ]
      throw new ConvexError({ kind: 'NotConfigured', missing })
    }
    if (!(await sameSecret(key, mintKey))) {
      throw new ConvexError({ kind: 'Forbidden' })
    }
    const ipHash = ip ? await hashIp(ip, salt) : undefined
    if (ipHash) {
      await rateLimiter.limit(ctx, 'session_create_ip', {
        key: ipHash,
        throws: true,
      })
    }
    await rateLimiter.limit(ctx, 'session_create', { throws: true })
    const profile = { ipHash, legacyVisitorId }
    const userId = await returningUser(ctx, profile)
    const tokens = userId
      ? await ctx.convexAuth.completeSignIn({
          userId,
          profile,
          authenticatedBy: components.auth,
        })
      : await ctx.convexAuth.completeSignUp({
          profile,
          authenticatedBy: components.auth,
        })
    return { status: 'complete' as const, tokens }
  },
})

/** A keyed hash of the visitor's IP address, so the address isn't stored. */
async function hashIp(ip: string, salt: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(salt),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(ip),
  )
  return [...new Uint8Array(mac)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** Compares two secrets by their hashes, so timing says nothing about them. */
async function sameSecret(given: string, expected: string) {
  const digest = async (s: string) =>
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)),
    )
  const [a, b] = await Promise.all([digest(given), digest(expected)])
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}
