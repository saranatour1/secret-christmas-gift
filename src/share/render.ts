import satori, { init as initYoga } from 'satori/standalone'
import type { SatoriOptions } from 'satori/standalone'
import { Resvg, initWasm as initResvg } from '@resvg/resvg-wasm'

import { CARD_HEIGHT, CARD_WIDTH, ShareCard } from './card'
import type { Card } from './card'

type Wasm = WebAssembly.Module | BufferSource

export type CardAssets = {
  yoga: Wasm
  resvg: Wasm
  hand: ArrayBuffer
  sans: ArrayBuffer
  loadAdditionalAsset?: SatoriOptions['loadAdditionalAsset']
}

let yogaReady: Promise<void> | undefined
let resvgReady: Promise<void> | undefined

function retryable(start: Promise<void>, reset: () => void) {
  return start.catch((error: unknown) => {
    reset()
    throw error
  })
}

function init(assets: CardAssets) {
  yogaReady ??= retryable(initYoga(assets.yoga), () => {
    yogaReady = undefined
  })
  resvgReady ??= retryable(initResvg(assets.resvg), () => {
    resvgReady = undefined
  })
  return Promise.all([yogaReady, resvgReady])
}

export async function renderCard(
  card: Card,
  assets: CardAssets,
): Promise<Uint8Array<ArrayBuffer>> {
  await init(assets)
  const svg = await satori(ShareCard(card), {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    fonts: [
      { name: 'Shantell Sans', data: assets.hand, weight: 500 },
      { name: 'Nunito', data: assets.sans, weight: 800 },
    ],
    loadAdditionalAsset: assets.loadAdditionalAsset,
  })
  return new Uint8Array(new Resvg(svg).render().asPng())
}

const TWEMOJI = 'https://cdnjs.cloudflare.com/ajax/libs/twemoji/14.0.2/svg/'

export function emojiCode(emoji: string) {
  const chars = emoji.includes('\u200d') ? emoji : emoji.replace(/\ufe0f/g, '')
  return Array.from(chars, (c) => c.codePointAt(0)?.toString(16)).join('-')
}

export const loadEmoji: SatoriOptions['loadAdditionalAsset'] = async (
  code,
  segment,
) => {
  if (code !== 'emoji') return []
  try {
    const response = await fetch(`${TWEMOJI}${emojiCode(segment)}.svg`)
    if (!response.ok) return []
    return `data:image/svg+xml;base64,${btoa(await response.text())}`
  } catch {
    return []
  }
}
