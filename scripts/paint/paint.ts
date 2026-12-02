// Paints the page backgrounds and saves them as WebP in
// src/assets/backgrounds. Each painting is an SVG drawn in code, with seeded
// randomness so it comes out the same every time. Chromium renders the SVG
// and encodes the WebP.
//
// Usage: vpx scripts/paint/paint.ts [name ...]
//
// With no names, it paints them all. To add a painting, write a function that
// returns its SVG, add it to PAINTINGS below, run this, then add the
// background to BACKGROUNDS in src/gifts/backgrounds.ts.
//
// Needs Playwright and its Chromium, which the app doesn't depend on. One way
// to get them without adding a dependency:
//
//   npm install -g playwright && npx playwright install chromium
//   NODE_PATH="$(npm root -g)" vpx scripts/paint/paint.ts
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

import { ALL as closeUps } from './cats-close.ts'
import { ALL as lyingCats } from './cats-lying.ts'
import { ALL as outdoorCats } from './cats-outdoors.ts'
import { ALL as ducklings } from './ducklings.ts'
import { ALL as flowers } from './flowers.ts'

const PAINTINGS: Record<string, () => string> = {
  ...flowers,
  ...lyingCats,
  ...outdoorCats,
  ...closeUps,
  ...ducklings,
}

/** Paintings render at twice their SVG size, but no side longer than this. */
const MAX_SIDE = 2000
/** WebP quality. The painted texture hides the compression well. */
const QUALITY = 0.6

const names = process.argv.slice(2)
const unknown = names.filter((name) => !(name in PAINTINGS))
if (unknown.length) {
  console.error(
    `No painting called ${unknown.join(', ')}. ` +
      `There are: ${Object.keys(PAINTINGS).join(', ')}.`,
  )
  process.exit(1)
}

const out = new URL('../../src/assets/backgrounds/', import.meta.url)
const browser = await loadChromium().launch()
try {
  for (const name of names.length ? names : Object.keys(PAINTINGS)) {
    const svg = PAINTINGS[name]()
    const [w, h] = svg
      .match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)!
      .slice(1)
      .map(Number)
    const scale = Math.min(2, MAX_SIDE / Math.max(w, h))
    const wide = Math.round(w * scale)
    const high = Math.round(h * scale)
    const page = await browser.newPage()
    await page.setContent('<!doctype html><body></body>')
    const webp = await page.evaluate(
      async ({ src, width, height, quality }) => {
        const image = new Image(width, height)
        image.src = src
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        canvas.getContext('2d')!.drawImage(image, 0, 0, width, height)
        const blob = await new Promise<Blob | null>((done) =>
          canvas.toBlob(done, 'image/webp', quality),
        )
        const bytes = new Uint8Array(await blob!.arrayBuffer())
        let binary = ''
        for (let i = 0; i < bytes.length; i += 0x8000)
          binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
        return btoa(binary)
      },
      {
        src: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
        width: wide,
        height: high,
        quality: QUALITY,
      },
    )
    await page.close()
    const file = fileURLToPath(new URL(`${name}.webp`, out))
    writeFileSync(file, Buffer.from(webp, 'base64'))
    console.log(`Painted ${file} (${wide}×${high})`)
  }
} finally {
  await browser.close()
}

type Page = {
  setContent: (html: string) => Promise<void>
  evaluate: <T, A>(fn: (arg: A) => Promise<T>, arg: A) => Promise<T>
  close: () => Promise<void>
}

type Chromium = {
  launch: () => Promise<{
    newPage: () => Promise<Page>
    close: () => Promise<void>
  }>
}

/** Playwright's Chromium, from wherever Node can find Playwright. */
function loadChromium(): Chromium {
  try {
    const playwright = createRequire(import.meta.url)('playwright') as {
      chromium: Chromium
    }
    return playwright.chromium
  } catch {
    console.error(
      'This needs Playwright and its Chromium. See the top of ' +
        'scripts/paint/paint.ts for how to install them.',
    )
    process.exit(1)
  }
}
