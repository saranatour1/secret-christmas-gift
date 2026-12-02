// Turns a photo into a page background: crops it, gives it the app's soft,
// warm look, and works out its depth map, so the parallax runs without
// visitors downloading the depth model.
//
// Usage: vpx scripts/add-background.ts <photo> <name> [--crop WxH+X+Y]
//
// Writes src/assets/backgrounds/<name>.webp and <name>.depth.png. Then add
// the background to BACKGROUNDS in src/gifts/backgrounds.ts. Needs
// ImageMagick's `convert` (or `magick`) on your PATH.
import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import {
  inferenceSize,
  jointBilateralUpsample,
  nearnessToRgba,
  normalizeDepth,
  resizeRgba,
  resolveModel,
  rgbaToNchw,
} from 'img-auto-parallax/internal'

/** The longest side a background keeps. Phones show them at about this size. */
const MAX_SIDE = 2000
/** The depth map's size, as a fraction of the photo's. It only steers pixels. */
const DEPTH_SCALE = 0.5
/** Gray levels in the depth map: plenty for the shift, and a smaller PNG. */
const DEPTH_LEVELS = 64
/** Lower contrast, a little less color, and a warm wash. */
const LOOK = [
  '+sigmoidal-contrast',
  '2.5,50%',
  '-modulate',
  '103,88',
  '-fill',
  '#ffd7a8',
  '-colorize',
  '7%',
]

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { crop: { type: 'string' } },
})
const [photo, name] = positionals
if (!photo || !name || !/^[a-z0-9-]+$/.test(name)) {
  console.error(
    'Usage: vpx scripts/add-background.ts <photo> <name> [--crop WxH+X+Y]\n' +
      'The name is lowercase letters, digits and dashes, like sleepy-cat.',
  )
  process.exit(1)
}

const out = new URL('../src/assets/backgrounds/', import.meta.url)
const image = fileURLToPath(new URL(`${name}.webp`, out))
const depth = fileURLToPath(new URL(`${name}.depth.png`, out))

const magick = findMagick()
const crop = values.crop ? ['-crop', values.crop, '+repage'] : []
magick([
  photo,
  '-auto-orient',
  ...crop,
  '-resize',
  `${MAX_SIDE}x${MAX_SIDE}>`,
  ...LOOK,
  '-strip',
  '-quality',
  '80',
  image,
])
const [width, height] = magick([image, '-format', '%w %h', 'info:'])
  .toString()
  .split(' ')
  .map(Number)

// Depth Anything, the model the element would otherwise run in the browser.
const model = resolveModel('depth-anything', true)
const ort = await loadOnnxRuntime()
const session = await ort.InferenceSession.create(
  readFileSync(fileURLToPath(model.url)),
  { executionProviders: ['wasm'] },
)
const rgba = magick([image, '-depth', '8', 'rgba:-'])
const [lw, lh] = inferenceSize(model, width, height, 518)
const input = rgbaToNchw(
  resizeRgba(rgba, width, height, lw, lh),
  lw,
  lh,
  model.normalization,
)
const result = await session.run({
  [model.inputName]: new ort.Tensor('float32', input, [1, 3, lh, lw]),
})
const nearness = normalizeDepth(
  result[model.outputName].data as Float32Array,
  model.output,
)

// Upsampled against the photo, so depth edges follow the photo's edges.
const dw = Math.round(width * DEPTH_SCALE)
const dh = Math.round(height * DEPTH_SCALE)
const guide = resizeRgba(rgba, width, height, dw, dh)
const map = jointBilateralUpsample(nearness, lw, lh, guide, dw, dh)
magick(
  [
    '-size',
    `${dw}x${dh}`,
    '-depth',
    '8',
    'rgba:-',
    '-alpha',
    'off',
    '-colorspace',
    'gray',
    '-define',
    'png:color-type=0',
    // Just the pixels: no timestamps, so the same photo gives the same file.
    '-define',
    'png:exclude-chunk=all',
    depth,
  ],
  nearnessToRgba(map, DEPTH_LEVELS),
)

console.log(`Wrote ${image} (${width}×${height})`)
console.log(`Wrote ${depth} (${dw}×${dh})`)

/** Runs ImageMagick 7's `magick`, or `convert` from ImageMagick 6. */
function findMagick() {
  for (const command of ['magick', 'convert']) {
    try {
      execFileSync(command, ['-version'], { stdio: 'ignore' })
      return (args: Array<string>, stdin?: Uint8ClampedArray) =>
        execFileSync(command, args, {
          input: stdin,
          maxBuffer: 1 << 28,
        })
    } catch {
      // Not installed; try the next.
    }
  }
  console.error('This needs ImageMagick: install it, then run this again.')
  process.exit(1)
}

type OnnxRuntime = {
  InferenceSession: {
    create: (
      model: Uint8Array,
      options: { executionProviders: Array<string> },
    ) => Promise<{
      run: (
        feeds: Record<string, unknown>,
      ) => Promise<Record<string, { data: unknown }>>
    }>
  }
  Tensor: new (
    type: 'float32',
    data: Float32Array,
    dims: Array<number>,
  ) => unknown
}

/**
 * ONNX Runtime, from img-auto-parallax's own dependencies, so it isn't a
 * second dependency of the app.
 */
async function loadOnnxRuntime(): Promise<OnnxRuntime> {
  const pkg = realpathSync(
    fileURLToPath(import.meta.resolve('img-auto-parallax/package.json')),
  )
  const path = createRequire(pkg).resolve('onnxruntime-web')
  const runtime = (await import(path)) as OnnxRuntime & {
    default?: OnnxRuntime
  }
  return runtime.default ?? runtime
}
