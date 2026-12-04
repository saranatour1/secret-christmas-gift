// Makes the page background: a soft painting of a snowy winter night. Claude
// Opus paints it as HTML and SVG on the Convex AI Gateway, with the AI SDK
// (see convex/model/painter.ts), and the HTML is kept in scripts/backgrounds.
// Chromium then draws that HTML into a canvas with HTML-in-Canvas
// (drawElementImage), gives it a slight brush wobble and a paper texture, and
// encodes a compact WebP into src/assets/backgrounds.
//
// Usage: vpx scripts/backgrounds.ts [--deployment <name>] [--repaint]
//
// When the HTML is already in scripts/backgrounds, it is drawn again from it,
// which is free. --repaint asks Opus for a new painting, which runs against
// your dev deployment, or the one given with --deployment, and needs
// convex/model/painter.ts pushed and the AI Gateway on (a paid Convex plan).
// Every painting comes out different, so look at it and paint again if it
// came out wrong.
//
// Needs Playwright and a Chromium with HTML-in-Canvas, which the app doesn't
// depend on. One way to get them without adding a dependency:
//
//   npm install -g playwright && npx playwright install chromium
//   NODE_PATH="$(npm root -g)" vpx scripts/backgrounds.ts
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

/** The painting's name, for its HTML and WebP files. */
const NAME = 'winter-night'

/** The size Opus paints at, in CSS pixels. */
const WIDTH = 1600
const HEIGHT = 1000

/**
 * What the painting shows, and where. Phones show only a tall strip of it,
 * placed by `position` in src/gifts/backgrounds.ts.
 */
const BRIEF = `The scene: cozy winter vibes, a quiet street on a snowy winter night, in heavy snowfall. An old street lamp stands at about x=440, its lantern at about y=170, casting a warm golden glow that lights up the falling snow around it in a big soft halo and spills onto the fresh snow below. The sky is a deep, hazy slate blue, turning warm amber near the lamp. On the right, from about x=1050, the dim shape of a house with snow on its roof and one or two softly lit windows, with pines and round bushes heavy with snow in front of it. A few bare branches frosted white at the left edge. Untouched snow on the street fills the lower third, softly lit, rising gently from left to right, with faint tyre tracks. Snow falls everywhere in three layers: large soft flakes up close, middle flakes and fine distant ones, thickest in the lamp's light.

Colors: night blues from #26344a to #3e4f66, amber #e09a2a and butter #ffe7a8 for the light, cream #fffaf0 and oat #fff1d6 for the snow, cool blue-grey #9cb0c4 for the shadows in the snow, and wood brown #5b3a28 and pine green #2f4a40, both dimmed by the night.

Where it's seen: on a laptop the whole painting shows, but cards cover the middle, from about x=560 to x=1040 and y=100 to y=950, so keep that area simple: sky, falling snow and the edge of the glow. A phone shows only a tall strip from about x=365 to x=830, mostly covered by cards as well, so the lamp and its halo near the top of that strip carry the mood there.`

/** How much larger the WebP is than the painting, for a sharper picture. */
const SCALE = 1.2
/** WebP quality. Soft washes keep well at this. */
const QUALITY = 0.75

const args = process.argv.slice(2)
const at = args.indexOf('--deployment')
const deployment = at >= 0 ? args.slice(at, at + 2) : []
const repaint = args.includes('--repaint')

const source = new URL(`backgrounds/${NAME}.html`, import.meta.url)
if (repaint || !existsSync(source)) {
  const html = (await convex('model/painter:paint', {
    brief: BRIEF,
    width: WIDTH,
    height: HEIGHT,
  })) as string
  mkdirSync(new URL('backgrounds/', import.meta.url), { recursive: true })
  writeFileSync(source, `${html}\n`)
  console.log(`Painted ${fileURLToPath(source)}`)
}

const browser = await loadChromium().launch()
try {
  const webp = await draw(readFileSync(source, 'utf8'))
  const file = fileURLToPath(
    new URL(`../src/assets/backgrounds/${NAME}.webp`, import.meta.url),
  )
  writeFileSync(file, webp)
  console.log(`Made ${file} (${Math.round(webp.length / 1024)} KB)`)
} finally {
  await browser.close()
}

/**
 * Draws the painting's HTML into a canvas with HTML-in-Canvas, and encodes
 * it. The page can't run the painting's scripts or load anything, so the HTML
 * only ever draws what is written in it.
 */
async function draw(painting: string): Promise<Buffer> {
  const width = Math.round(WIDTH * SCALE)
  const height = Math.round(HEIGHT * SCALE)
  const page = await browser.newPage()
  try {
    await page.route('**/*', (route) => route.abort())
    await page.setContent(`<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<body style="margin:0">
<canvas id="canvas" width="${width}" height="${height}" content="drawable">
  <div id="art" drawable style="position:relative;overflow:hidden;width:${WIDTH}px;height:${HEIGHT}px;zoom:${SCALE}">
    <svg width="0" height="0" style="position:absolute">
      <!-- Bends every edge a little, like a brush. -->
      <filter id="wobble" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="7"/>
        <feDisplacementMap in="SourceGraphic" scale="3" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </svg>
    <!-- Slightly larger, so the wobble's ragged edge is cut off. -->
    <div style="filter:url(#wobble);transform:scale(1.01)">${painting}</div>
    <!-- Soft mottling, like paint soaking into paper. -->
    <svg width="${WIDTH}" height="${HEIGHT}" style="position:absolute;inset:0;mix-blend-mode:multiply">
      <filter id="paper" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="4" seed="2"/>
        <feColorMatrix values="0.3 0 0 0 0.82  0.3 0 0 0 0.8  0.3 0 0 0 0.76  0 0 0 0 1"/>
      </filter>
      <rect width="100%" height="100%" filter="url(#paper)"/>
    </svg>
  </div>
</canvas>`)
    const base64 = await page.evaluate(async (quality) => {
      const canvas = document.getElementById('canvas') as HTMLCanvasElement & {
        requestPaint: () => void
      }
      const art = document.getElementById('art')!
      const context = canvas.getContext('2d') as CanvasRenderingContext2D & {
        drawElementImage?: (element: Element, x: number, y: number) => void
      }
      const drawElementImage = context.drawElementImage?.bind(context)
      if (!drawElementImage) {
        throw new Error('This Chromium has no HTML-in-Canvas')
      }
      await new Promise<void>((done, fail) => {
        canvas.addEventListener(
          'paint',
          () => {
            try {
              drawElementImage(art, 0, 0)
              done()
            } catch (error) {
              fail(error)
            }
          },
          { once: true },
        )
        canvas.requestPaint()
      })
      const blob = await new Promise<Blob | null>((done) =>
        canvas.toBlob(done, 'image/webp', quality),
      )
      const bytes = new Uint8Array(await blob!.arrayBuffer())
      let binary = ''
      for (let i = 0; i < bytes.length; i += 0x8000)
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      return btoa(binary)
    }, QUALITY)
    return Buffer.from(base64, 'base64')
  } finally {
    await page.close()
  }
}

/** Runs a Convex function with the Convex CLI, and parses what it returns. */
async function convex(name: string, input: object): Promise<unknown> {
  const { stdout } = await promisify(execFile)(
    'pnpm',
    ['exec', 'convex', 'run', ...deployment, name, JSON.stringify(input)],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
  )
  // A function that returns null prints nothing.
  return stdout.trim() ? JSON.parse(stdout) : null
}

type Page = {
  route: (
    url: string,
    handler: (route: { abort: () => Promise<void> }) => Promise<void>,
  ) => Promise<void>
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
        'scripts/backgrounds.ts for how to install them.',
    )
    process.exit(1)
  }
}
