import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'
import { DatabuddyProvider } from '@databuddy/sdk/react'
import { createServerFn } from '@tanstack/react-start'

import appCss from '../styles.css?url'

/**
 * The Databuddy website ID, from `vars` in wrangler.jsonc. The browser can't
 * read the Worker's variables, so the page gets it from the server.
 */
const databuddyId = createServerFn().handler(async () => {
  const { env } = await import('cloudflare:workers')
  return env.DATABUDDY_WEBSITE_ID
})

export const Route = createRootRoute({
  loader: () => databuddyId(),
  // It never changes, so moving between pages doesn't ask the server again.
  staleTime: Infinity,
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: 'Secret Christmas Gift',
      },
    ],
    links: [
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      {
        rel: 'preconnect',
        href: 'https://fonts.gstatic.com',
        crossOrigin: 'anonymous',
      },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Nunito:wght@400..800&family=Shantell+Sans:wght@500..600&display=swap',
      },
      {
        rel: 'stylesheet',
        href: appCss,
      },
    ],
  }),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  const websiteId = Route.useLoaderData()
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <DatabuddyProvider
          clientId={websiteId}
          autocapture={{ webVitals: true, errors: true, outgoingLinks: true }}
          // One page in the dashboard for every shared note, not one each.
          maskPaths={['/n/*']}
          replay
        />
        <TanStackDevtools
          config={{
            position: 'bottom-right',
          }}
          plugins={[
            {
              name: 'Tanstack Router',
              render: <TanStackRouterDevtoolsPanel />,
            },
          ]}
        />
        <Scripts />
      </body>
    </html>
  )
}
