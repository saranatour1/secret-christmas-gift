import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/og/$slug')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { ogImage } = await import('#/share/og')
        return ogImage(request, params.slug)
      },
    },
  },
})
