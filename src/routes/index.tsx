import { createFileRoute } from '@tanstack/react-router'

import { SecretGift } from '../components/SecretGift'
import { CARD_HEIGHT, CARD_WIDTH, SITE_TAGLINE } from '#/share/card'
import { siteOrigin } from '#/share/origin'

const SITE = 'Secret Christmas Gift'

export const Route = createFileRoute('/')({
  loader: () => ({ origin: siteOrigin() }),
  // What Slack, X and other link previews show for the site.
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const image = `${loaderData.origin}/og`
    return {
      meta: [
        { name: 'description', content: SITE_TAGLINE },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: SITE },
        { property: 'og:title', content: SITE },
        { property: 'og:description', content: SITE_TAGLINE },
        { property: 'og:url', content: `${loaderData.origin}/` },
        { property: 'og:image', content: image },
        { property: 'og:image:type', content: 'image/png' },
        { property: 'og:image:width', content: String(CARD_WIDTH) },
        { property: 'og:image:height', content: String(CARD_HEIGHT) },
        { property: 'og:image:alt', content: SITE_TAGLINE },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: SITE },
        { name: 'twitter:description', content: SITE_TAGLINE },
        { name: 'twitter:image', content: image },
        { name: 'twitter:image:alt', content: SITE_TAGLINE },
      ],
    }
  },
  component: SecretGift,
})
