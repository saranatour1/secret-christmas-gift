// Every request to the Worker passes through here first.
import { createMiddleware, createStart } from '@tanstack/react-start'
import { trackAgents } from '@databuddy/sdk/agents'

import { DATABUDDY_CLIENT_ID } from './analytics'

/**
 * Tells Databuddy about visits from AI crawlers and agents, such as GPTBot
 * and ClaudeBot. They never run the page's JavaScript, so the tracker in
 * __root.tsx can't count them. Everyone else is left alone, and the reply
 * doesn't wait for Databuddy.
 */
const aiTraffic = createMiddleware().server(async ({ request, next }) => {
  const { waitUntil } = await import('cloudflare:workers')
  waitUntil(trackAgents(request, { websiteId: DATABUDDY_CLIENT_ID }))
  return next()
})

export const startInstance = createStart(() => ({
  requestMiddleware: [aiTraffic],
}))
