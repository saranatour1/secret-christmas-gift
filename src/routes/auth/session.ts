import { createFileRoute } from '@tanstack/react-router'

import { start } from '#/session/server'

export const Route = createFileRoute('/auth/session')({
  server: { handlers: { POST: ({ request }) => start(request) } },
})
