import { Link, createFileRoute } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestUrl } from '@tanstack/react-start/server'
import { useState } from 'react'

import { Garland } from '#/components/Garland'
import { PaintedBackground } from '#/components/PaintedBackground'
import { sharedNote } from '#/gifts'
import { pickBackground } from '#/gifts/backgrounds'
import { CARD_HEIGHT, CARD_WIDTH } from '#/share/card'
import { shareUrl } from '#/share/links'

const SITE = 'Secret Christmas Gift'
const TITLE = 'A note from a stranger'

const siteOrigin = createIsomorphicFn()
  .server(() => getRequestUrl().origin)
  .client(() => window.location.origin)

export const Route = createFileRoute('/n/$noteId')({
  loader: async ({ params }) => ({
    text: await sharedNote(params.noteId),
    origin: siteOrigin(),
  }),
  head: ({ loaderData, params }) => {
    if (!loaderData?.text) {
      return {
        meta: [{ title: SITE }, { name: 'robots', content: 'noindex' }],
      }
    }
    const { text, origin } = loaderData
    const image = `${origin}/og/${params.noteId}`
    return {
      meta: [
        { title: `${TITLE} · ${SITE}` },
        { name: 'description', content: text },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: SITE },
        { property: 'og:title', content: TITLE },
        { property: 'og:description', content: text },
        { property: 'og:url', content: shareUrl(origin, params.noteId) },
        { property: 'og:image', content: image },
        { property: 'og:image:type', content: 'image/png' },
        { property: 'og:image:width', content: String(CARD_WIDTH) },
        { property: 'og:image:height', content: String(CARD_HEIGHT) },
        { property: 'og:image:alt', content: text },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: TITLE },
        { name: 'twitter:description', content: text },
        { name: 'twitter:image', content: image },
        { name: 'twitter:image:alt', content: text },
      ],
    }
  },
  component: SharedNote,
})

function SharedNote() {
  const { text } = Route.useLoaderData()
  const [background] = useState(() => pickBackground())
  return (
    <main className="table-top relative flex min-h-screen flex-col overflow-hidden text-ink">
      <PaintedBackground background={background} />
      <Garland />
      <div className="relative mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center px-5 pt-16 pb-7 lg:max-w-[540px]">
        <section className="card rise p-[18px]">
          <h1 className="text-lg leading-[26px] font-extrabold">
            {text ? TITLE : 'This note isn’t shared anymore'}
          </h1>
          {text ? (
            <p className="mt-3 rounded-xl bg-paper p-4 font-hand text-lg leading-[27px] font-medium break-words shadow-[inset_0_0_0_1.5px_var(--color-oat-line)]">
              {text}
            </p>
          ) : null}
          <p className="mt-2.5 text-sm leading-5 text-muted">
            {text
              ? 'Someone wrote this for a stranger at Christmas. Open a gift to get a note of your own.'
              : 'It may have been taken down. There are more notes waiting for you.'}
          </p>
          <Link to="/" className="btn btn-primary mt-4 w-full no-underline">
            Open a secret gift
          </Link>
        </section>
      </div>
    </main>
  )
}
