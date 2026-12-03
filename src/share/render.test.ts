import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vite-plus/test'

import {
  CARD_HEIGHT,
  CARD_WIDTH,
  NOTE_HEADING,
  SITE_TAGLINE,
  ShareCard,
  textSize,
} from './card'
import { emojiCode, renderCard } from './render'

function bytes(path: string) {
  const file = readFileSync(new URL(path, import.meta.url))
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
}

const assets = {
  yoga: readFileSync(
    new URL('../../node_modules/satori/yoga.wasm', import.meta.url),
  ),
  resvg: readFileSync(
    new URL(
      '../../node_modules/@resvg/resvg-wasm/index_bg.wasm',
      import.meta.url,
    ),
  ),
  hand: bytes('./fonts/ShantellSans-500.ttf.bin'),
  sans: bytes('./fonts/Nunito-800.ttf.bin'),
}

describe('the share card', () => {
  it('renders a PNG the size X and Reddit expect', async () => {
    const png = await renderCard(
      {
        text: 'You are doing better than you think.',
        host: 'secrets.428.lol',
        heading: NOTE_HEADING,
      },
      assets,
    )
    expect([...png.subarray(0, 8)]).toEqual([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ])
    const header = new DataView(png.buffer, png.byteOffset + 16, 8)
    expect(header.getUint32(0)).toBe(CARD_WIDTH)
    expect(header.getUint32(4)).toBe(CARD_HEIGHT)
  })

  it('renders the longest note a visitor can write', async () => {
    const png = await renderCard(
      {
        text: 'x '.repeat(140).trim(),
        host: 'secrets.428.lol',
        heading: NOTE_HEADING,
      },
      assets,
    )
    expect(png.length).toBeGreaterThan(0)
  })

  it('renders the site’s own card, without a heading', async () => {
    const png = await renderCard(
      { text: SITE_TAGLINE, host: 'secrets.428.lol' },
      assets,
    )
    expect(png.length).toBeGreaterThan(0)
  })

  it('shows a heading only when it has one', () => {
    const card = (heading?: string) =>
      JSON.stringify(ShareCard({ text: SITE_TAGLINE, host: 'h', heading }))
    expect(card(NOTE_HEADING)).toContain(NOTE_HEADING)
    expect(card()).not.toContain(NOTE_HEADING)
  })

  it('makes longer notes smaller', () => {
    const sizes = [40, 100, 180, 280].map((n) => textSize('a'.repeat(n)))
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a))
  })
})

describe('emojiCode', () => {
  it.each([
    ['❤️', '2764'],
    ['🎄', '1f384'],
    ['👨‍👩‍👧', '1f468-200d-1f469-200d-1f467'],
  ])('names %s as Twemoji does', (emoji, code) => {
    expect(emojiCode(emoji)).toBe(code)
  })
})
