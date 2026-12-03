import yoga from 'satori/yoga.wasm'
import resvg from '@resvg/resvg-wasm/index_bg.wasm'

import { sharedNote } from '../gifts'
import { NOTE_HEADING, SITE_TAGLINE } from './card'
import sans from './fonts/Nunito-800.ttf.bin'
import hand from './fonts/ShantellSans-500.ttf.bin'
import { loadEmoji, renderCard } from './render'

/** A shared note's card, or 404 once the note isn't shared anymore. */
export function ogImage(request: Request, noteId: string) {
  return cardImage(request, () => sharedNote(noteId), NOTE_HEADING)
}

/** The site's own card, for links to the home page. */
export function siteImage(request: Request) {
  return cardImage(request, () => Promise.resolve(SITE_TAGLINE))
}

/**
 * The card for `text`, under `heading` if given, as a PNG, or 404 when
 * there's no text. Cards are kept in Cloudflare's cache for a day, by URL.
 */
async function cardImage(
  request: Request,
  text: () => Promise<string | null>,
  heading?: string,
) {
  const cache = (caches as unknown as { default: Cache }).default
  const cached = await cache.match(request.url)
  if (cached) return cached
  const found = await text()
  if (!found) {
    return new Response('Not found', {
      status: 404,
      headers: { 'cache-control': 'no-store' },
    })
  }
  const host = new URL(request.url).host
  const png = await renderCard(
    { text: found, host, heading },
    {
      yoga,
      resvg,
      hand,
      sans,
      loadAdditionalAsset: loadEmoji,
    },
  )
  const response = new Response(png, {
    headers: {
      'content-type': 'image/png',
      'cache-control': 'public, max-age=86400',
    },
  })
  await cache.put(request.url, response.clone())
  return response
}
