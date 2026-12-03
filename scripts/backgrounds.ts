// Makes the page backgrounds: realistic winter photos of cats, ducklings and
// greenery. Each picture is generated on the Convex AI Gateway with the AI
// SDK (see convex/pictures.ts), then Chromium's canvas crops it and encodes
// a compact WebP into src/assets/backgrounds.
//
// Usage: vpx scripts/backgrounds.ts [--deployment <name>] [name ...]
//
// With no names, it makes them all. It runs against your dev deployment, or
// the one given with --deployment, which needs convex/pictures.ts pushed and
// the AI Gateway on (a paid Convex plan). Every run gives new pictures, so
// look at each one and make again any that came out wrong. To add one, add a
// prompt to PICTURES, run this with its name, then add it to BACKGROUNDS in
// src/gifts/backgrounds.ts with a position that keeps its subject in view.
//
// Needs Playwright and its Chromium, which the app doesn't depend on. One way
// to get them without adding a dependency:
//
//   npm install -g playwright && npx playwright install chromium
//   NODE_PATH="$(npm root -g)" vpx scripts/backgrounds.ts
import { execFile } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

/** How every picture should look, after what's in it. */
const STYLE =
  'Realistic photograph, natural colors, soft natural light, shot on a ' +
  'full-frame camera with a 50mm lens, shallow depth of field. The subject ' +
  'is in the middle of the frame with calm, softly blurred space around it. ' +
  'No text, no logos, no watermark, no people.'

const PICTURES: Record<string, string> = {
  holly:
    'Close-up of holly branches with glossy dark green leaves and clusters ' +
    'of bright red berries, dusted with fresh snow, on a winter morning.',
  'snowy-pine':
    'Close-up of evergreen pine branches heavy with fresh powdery snow, ' +
    'with a few frosted pine cones, in pale blue morning light.',
  'frosted-berries':
    'Close-up of red rose hips on bare twigs covered in delicate white hoar ' +
    'frost, low golden winter sun glowing behind them.',
  'fireside-cat':
    'A fluffy white and grey cat curled up asleep on a chunky knitted ' +
    'blanket beside a glowing fireplace, warm Christmas tree lights out of ' +
    'focus behind it, on a cozy winter evening.',
  'window-cat':
    'A ginger tabby cat lying in a patch of low winter sunlight on a wide ' +
    'wooden windowsill, eyes half closed, frost at the edges of the window ' +
    'panes and a snowy garden outside.',
  'mountain-cat':
    'A brown tabby cat seen from behind, sitting in fresh snow on a ' +
    'hillside, looking out over a valley of snow-covered pine forest and ' +
    'mountains in the late afternoon.',
  'snow-kitten':
    'A ginger kitten with big round eyes peeking over a soft bank of fresh ' +
    'snow in a garden, a few snowflakes falling.',
  'ornament-paw':
    'A white cat reaching up with one paw to bat a red glass bauble hanging ' +
    'from a decorated Christmas tree branch, warm fairy lights glowing out of ' +
    'focus.',
  'tree-kitten':
    'A curious tabby kitten peeking out from between the branches of a ' +
    'decorated Christmas tree, wide eyes, warm fairy lights and gold ' +
    'ornaments around it.',
  'snow-duckling':
    'A fluffy yellow duckling standing on a light dusting of fresh snow, ' +
    'snowflakes drifting down, photographed low to the ground.',
  'santa-hat-duckling':
    'A fluffy yellow duckling wearing a tiny knitted red Santa hat, sitting ' +
    'on a cream wool blanket with warm Christmas lights glowing out of focus.',
}

/** Every background's size: the model's own landscape size, so no upscaling. */
const WIDTH = 1536
const HEIGHT = 1024
/** WebP quality. Photos behind the frosted card hide the compression well. */
const QUALITY = 0.55
/** How many pictures to generate at once. */
const AT_ONCE = 4

const args = process.argv.slice(2)
const at = args.indexOf('--deployment')
const deployment = at >= 0 ? args.splice(at, 2).slice(0, 2) : []
const names = args.length ? args : Object.keys(PICTURES)
const unknown = names.filter((name) => !(name in PICTURES))
if (unknown.length) {
  console.error(
    `No background called ${unknown.join(', ')}. ` +
      `There are: ${Object.keys(PICTURES).join(', ')}.`,
  )
  process.exit(1)
}

const out = new URL('../src/assets/backgrounds/', import.meta.url)
const browser = await loadChromium().launch()
try {
  const queue = [...names]
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let name = queue.shift(); name; name = queue.shift()) {
        await make(name)
      }
    }),
  )
} finally {
  await browser.close()
}

/** Generates one background, crops and encodes it, and saves it. */
async function make(name: string) {
  const picture = (await convex('pictures:generate', {
    prompt: `${PICTURES[name]} ${STYLE}`,
    width: WIDTH,
    height: HEIGHT,
  })) as { storageId: string; url: string; mediaType: string }
  const response = await fetch(picture.url)
  if (!response.ok) throw new Error(`Couldn't download ${name}`)
  const original = Buffer.from(await response.arrayBuffer())
  await convex('pictures:forget', { storageId: picture.storageId })

  const page = await browser.newPage()
  try {
    await page.setContent('<!doctype html><body></body>')
    const webp = await page.evaluate(
      async ({ src, width, height, quality }) => {
        const image = new Image()
        image.src = src
        await image.decode()
        // Crops to fill width × height from the middle, like object-fit: cover.
        const scale = Math.max(
          width / image.naturalWidth,
          height / image.naturalHeight,
        )
        const w = width / scale
        const h = height / scale
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')!
        context.imageSmoothingQuality = 'high'
        context.drawImage(
          image,
          (image.naturalWidth - w) / 2,
          (image.naturalHeight - h) / 2,
          w,
          h,
          0,
          0,
          width,
          height,
        )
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
        src: `data:${picture.mediaType};base64,${original.toString('base64')}`,
        width: WIDTH,
        height: HEIGHT,
        quality: QUALITY,
      },
    )
    const file = fileURLToPath(new URL(`${name}.webp`, out))
    const encoded = Buffer.from(webp, 'base64')
    writeFileSync(file, encoded)
    console.log(`Made ${file} (${Math.round(encoded.length / 1024)} KB)`)
  } finally {
    await page.close()
  }
}

/** Runs a Convex function with the Convex CLI, and parses what it returns. */
async function convex(name: string, input: object): Promise<unknown> {
  const { stdout } = await promisify(execFile)(
    'pnpm',
    ['exec', 'convex', 'run', ...deployment, name, JSON.stringify(input)],
    { encoding: 'utf8' },
  )
  // A function that returns null prints nothing.
  return stdout.trim() ? JSON.parse(stdout) : null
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
        'scripts/backgrounds.ts for how to install them.',
    )
    process.exit(1)
  }
}
