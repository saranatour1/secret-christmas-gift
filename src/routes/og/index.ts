import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/og/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { siteImage } = await import('#/share/og')
        return siteImage(request)
      },
    },
  },
})
