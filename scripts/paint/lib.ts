// Shared helpers for painting the backgrounds as SVG.
export type Rng = () => number

/** A seeded random number generator, so a painting comes out the same. */
export function rng(seed: number): Rng {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A number, short. */
export function n(v: number, digits = 1): string {
  const s = v.toFixed(digits)
  return s.includes('.') ? s.replace(/\.?0+$/, '') || '0' : s
}

export const between = (rand: Rng, a: number, b: number) => a + (b - a) * rand()
export const pick = <T>(rand: Rng, list: ReadonlyArray<T>): T =>
  list[Math.floor(rand() * list.length)]
/** Roughly normal, from -1 to 1. */
export const wobble = (rand: Rng) => (rand() + rand() + rand()) / 1.5 - 1

/** Mixes two #rrggbb colors. */
export function mix(a: string, b: string, t: number): string {
  const pa = parse(a)
  const pb = parse(b)
  return hex(pa.map((v, i) => v + (pb[i] - v) * t) as [number, number, number])
}

/** Lighter (t > 0) or darker (t < 0). */
export function shade(c: string, t: number): string {
  return t >= 0 ? mix(c, '#ffffff', t) : mix(c, '#000000', -t)
}

/** A color near `c`, a little lighter or darker. */
export function vary(rand: Rng, c: string, amount = 0.08): string {
  return shade(c, wobble(rand) * amount)
}

function parse(c: string): [number, number, number] {
  const v = c.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ]
}

function hex([r, g, b]: [number, number, number]): string {
  return (
    '#' +
    [r, g, b]
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}

/** Smooth 2D value noise, from 0 to 1. */
export function noise2(seed: number, scale: number) {
  const rand = rng(seed)
  const size = 64
  const grid = Array.from({ length: size * size }, () => rand())
  const at = (x: number, y: number) =>
    grid[(((y % size) + size) % size) * size + (((x % size) + size) % size)]
  const smooth = (t: number) => t * t * (3 - 2 * t)
  return (x: number, y: number) => {
    const fx = x / scale
    const fy = y / scale
    const x0 = Math.floor(fx)
    const y0 = Math.floor(fy)
    const tx = smooth(fx - x0)
    const ty = smooth(fy - y0)
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx
    return a + (b - a) * ty
  }
}

/**
 * Points spread out evenly, each at least `gap(x, y)` from the others, in
 * the box from (x0, y0) to (x1, y1).
 */
export function scatter(
  rand: Rng,
  box: [number, number, number, number],
  gap: (x: number, y: number) => number,
  tries = 4000,
): Array<[number, number]> {
  const [x0, y0, x1, y1] = box
  const points: Array<[number, number]> = []
  for (let i = 0; i < tries; i++) {
    const x = between(rand, x0, x1)
    const y = between(rand, y0, y1)
    const g = gap(x, y)
    if (g <= 0) continue
    if (points.every(([px, py]) => Math.hypot(px - x, py - y) >= g))
      points.push([x, y])
  }
  return points
}

/** A petal or leaf pointing up from (0, 0): `len` long, `w` at its widest. */
export function petal(len: number, w: number, tip = 0.9): string {
  const h = w / 2
  return (
    `M0 0C${n(h)} ${n(-len * 0.25)} ${n(h * 1.1)} ${n(-len * tip)} 0 ${n(-len)}` +
    `C${n(-h * 1.1)} ${n(-len * tip)} ${n(-h)} ${n(-len * 0.25)} 0 0Z`
  )
}

/**
 * A grass blade from (x, y), `len` long at `angle` degrees from straight up,
 * curving by `bend`.
 */
export function blade(
  x: number,
  y: number,
  len: number,
  angle: number,
  bend: number,
  w: number,
): string {
  const a = (angle * Math.PI) / 180
  const tx = x + Math.sin(a) * len
  const ty = y - Math.cos(a) * len
  // Control point off to one side, for the curve.
  const cx = x + Math.sin(a) * len * 0.55 + Math.cos(a) * bend
  const cy = y - Math.cos(a) * len * 0.55 + Math.sin(a) * bend
  const ox = Math.cos(a) * (w / 2)
  const oy = Math.sin(a) * (w / 2)
  return (
    `M${n(x - ox)} ${n(y - oy)}Q${n(cx)} ${n(cy)} ${n(tx)} ${n(ty)}` +
    `Q${n(cx + ox * 0.6)} ${n(cy + oy * 0.6)} ${n(x + ox)} ${n(y + oy)}Z`
  )
}

/** A closed, smooth shape through the points (Catmull-Rom). */
export function blob(points: ReadonlyArray<[number, number]>): string {
  const p = points
  const len = p.length
  let d = `M${n(p[0][0])} ${n(p[0][1])}`
  for (let i = 0; i < len; i++) {
    const p0 = p[(i - 1 + len) % len]
    const p1 = p[i]
    const p2 = p[(i + 1) % len]
    const p3 = p[(i + 2) % len]
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += `C${n(c1x)} ${n(c1y)} ${n(c2x)} ${n(c2y)} ${n(p2[0])} ${n(p2[1])}`
  }
  return d + 'Z'
}

/** An open, smooth line through the points. */
export function curve(points: ReadonlyArray<[number, number]>): string {
  const p = points
  let d = `M${n(p[0][0])} ${n(p[0][1])}`
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)]
    const p1 = p[i]
    const p2 = p[i + 1]
    const p3 = p[Math.min(p.length - 1, i + 2)]
    d +=
      `C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)} ` +
      `${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)} ` +
      `${n(p2[0])} ${n(p2[1])}`
  }
  return d
}

/** A blur filter, by id. */
export const blur = (id: string, sd: number) =>
  `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${sd}"/></filter>`

export function svg(w: number, h: number, defs: string, body: string) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
    `width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<defs>${defs}</defs>${body}</svg>\n`
  )
}

/**
 * Painterly finishing: `paint` wobbles edges like a brush, `paintSoft` a
 * little less, and `grain` is canvas texture laid over everything.
 */
export function paintDefs(seed = 3, scale = 5) {
  return (
    `<filter id="paint" x="-2%" y="-2%" width="104%" height="104%">` +
    `<feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="${seed}"/>` +
    `<feDisplacementMap in="SourceGraphic" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/></filter>` +
    `<filter id="paintSoft" x="-2%" y="-2%" width="104%" height="104%">` +
    `<feTurbulence type="fractalNoise" baseFrequency=".02" numOctaves="2" seed="${seed + 1}"/>` +
    `<feDisplacementMap in="SourceGraphic" scale="${scale * 2}" xChannelSelector="R" yChannelSelector="G"/></filter>` +
    `<filter id="grain" x="0" y="0" width="100%" height="100%">` +
    `<feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="${seed + 2}" stitchTiles="stitch"/>` +
    `<feColorMatrix values="0 0 0 0 .18  0 0 0 0 .14  0 0 0 0 .1  -1.4 0 0 0 .7"/></filter>` +
    `<filter id="streaks" x="0" y="0" width="100%" height="100%">` +
    `<feTurbulence type="fractalNoise" baseFrequency=".012 .09" numOctaves="3" seed="${seed + 3}"/>` +
    `<feColorMatrix values="0 0 0 0 1  0 0 0 0 .97  0 0 0 0 .9  1.6 0 0 0 -.8"/></filter>`
  )
}

/** Canvas grain and light brush streaks over a `w` by `h` picture. */
export function paintOver(w: number, h: number, grain = 0.35, streaks = 0.22) {
  return (
    `<rect width="${w}" height="${h}" filter="url(#streaks)" opacity="${streaks}"/>` +
    `<rect width="${w}" height="${h}" filter="url(#grain)" opacity="${grain}"/>`
  )
}
