import yoga from 'satori/yoga.wasm'
import resvg from '@resvg/resvg-wasm/index_bg.wasm'

import { sharedNote } from '../gifts'
import sans from './fonts/Nunito-800.ttf.bin'
import hand from './fonts/ShantellSans-500.ttf.bin'
import { loadEmoji, renderCard } from './render'

export async function ogImage(request: Request, noteId: string) {
  const cache = (caches as unknown as { default: Cache }).default
  const cached = await cache.match(request.url)
  if (cached) return cached
  const text = await sharedNote(noteId)
  if (!text) {
    return new Response('Not found', {
      status: 404,
      headers: { 'cache-control': 'no-store' },
    })
  }
  const png = await renderCard(text, new URL(request.url).host, {
    yoga,
    resvg,
    hand,
    sans,
    loadAdditionalAsset: loadEmoji,
  })
  const response = new Response(png, {
    headers: {
      'content-type': 'image/png',
      'cache-control': 'public, max-age=86400',
    },
  })
  await cache.put(request.url, response.clone())
  return response
}
