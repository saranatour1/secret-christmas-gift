import { createFileRoute } from '@tanstack/react-router'

import { llmsTxt } from '#/share/llms'

// Served by the Worker, not from public/, so the AI traffic middleware in
// start.ts sees AI tools reading it.
export const Route = createFileRoute('/llms.txt')({
  server: {
    handlers: {
      GET: ({ request }) =>
        new Response(llmsTxt(new URL(request.url).origin), {
          headers: {
            'content-type': 'text/plain; charset=utf-8',
            'cache-control': 'public, max-age=3600',
          },
        }),
    },
  },
})
