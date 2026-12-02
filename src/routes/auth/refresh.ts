import { createFileRoute } from '@tanstack/react-router'

import { refresh } from '#/session/server'

export const Route = createFileRoute('/auth/refresh')({
  server: { handlers: { POST: ({ request }) => refresh(request) } },
})
