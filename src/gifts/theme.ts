/** The reveal's colors, as CSS colors. */
export type Theme = { page: string; card: string; ink: string; accent: string }

type Rgb = [number, number, number]

const WHITE: Rgb = [255, 255, 255]
const BLACK: Rgb = [0, 0, 0]
const SAMPLE = 48

/**
 * The reveal's colors, taken from a picture: its most common color for the
 * page, a light tint of it for the card, a dark shade of it for text, and its
 * most vivid other color for the label. Undefined when the pixels can't be
 * read, such as a cross-origin picture without CORS.
 */
export function themeFromImage(image: HTMLImageElement): Theme | undefined {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SAMPLE
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return undefined
  let pixels: Uint8ClampedArray
  try {
    context.drawImage(image, 0, 0, SAMPLE, SAMPLE)
    pixels = context.getImageData(0, 0, SAMPLE, SAMPLE).data
  } catch {
    return undefined
  }

  // Group similar colors, eight levels per channel, most common first.
  const groups = new Map<number, { sum: Rgb; count: number }>()
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
    const group = groups.get(key) ?? { sum: [0, 0, 0], count: 0 }
    group.sum = [group.sum[0] + r, group.sum[1] + g, group.sum[2] + b]
    group.count++
    groups.set(key, group)
  }
  const colors = [...groups.values()]
    .map(({ sum, count }) => ({ rgb: sum.map((c) => c / count) as Rgb, count }))
    .sort((a, b) => b.count - a.count)

  const main = colors[0].rgb
  // Colors covering at least 1% of the picture, preferring a different hue
  // from the main one (the sun in a blue sky), else a richer shade of it.
  const visible = colors.filter((c) => c.count >= SAMPLE * SAMPLE * 0.01)
  const others = visible.filter(
    (c) => hueDistance(c.rgb, main) > 40 && saturation(c.rgb) > 0.35,
  )
  const vivid = (others.length ? others : visible).reduce((best, c) =>
    vividness(c) > vividness(best) ? c : best,
  ).rgb

  const card = mix(main, WHITE, 0.88)
  return {
    page: css(main),
    card: css(card),
    ink: css(darkenUntil(mix(main, BLACK, 0.55), card, 7)),
    accent: css(darkenUntil(vivid, card, 4.5)),
  }
}

function vividness({ rgb, count }: { rgb: Rgb; count: number }) {
  return saturation(rgb) * Math.sqrt(count)
}

function mix(a: Rgb, b: Rgb, amount: number): Rgb {
  return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * amount) as Rgb
}

/** Darkens `color` until it reaches a WCAG contrast `ratio` on `background`. */
function darkenUntil(color: Rgb, background: Rgb, ratio: number) {
  let result = color
  for (let i = 0; i < 20 && contrast(result, background) < ratio; i++) {
    result = mix(result, BLACK, 0.15)
  }
  return result
}

function contrast(a: Rgb, b: Rgb) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

function luminance(rgb: Rgb) {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function saturation(rgb: Rgb) {
  const max = Math.max(...rgb)
  return max === 0 ? 0 : (max - Math.min(...rgb)) / max
}

function hueDistance(a: Rgb, b: Rgb) {
  const d = Math.abs(hue(a) - hue(b))
  return Math.min(d, 360 - d)
}

function hue([r, g, b]: Rgb) {
  const max = Math.max(r, g, b)
  const range = max - Math.min(r, g, b)
  if (range === 0) return 0
  const h =
    max === r
      ? ((g - b) / range + 6) % 6
      : max === g
        ? (b - r) / range + 2
        : (r - g) / range + 4
  return h * 60
}

function css(rgb: Rgb) {
  return `rgb(${rgb.map(Math.round).join(' ')})`
}
