// Cats lying on their backs in the grass: a sleepy ragdoll among daisies,
// and an orange tabby sunbathing.
import {
  between,
  blob,
  blur,
  curve,
  n,
  noise2,
  paintDefs,
  paintOver,
  rng,
  svg,
  wobble,
} from './lib.ts'
import type { Rng } from './lib.ts'
import { field, grass, leaves, petalGradient, ring } from './flowers.ts'

type Pt = [number, number]

/** Points along a closed Catmull-Rom shape, for testing and edges. */
function outline(points: ReadonlyArray<Pt>, steps = 10): Array<Pt> {
  const p = points
  const len = p.length
  const out: Array<Pt> = []
  for (let i = 0; i < len; i++) {
    const p0 = p[(i - 1 + len) % len]
    const p1 = p[i]
    const p2 = p[(i + 1) % len]
    const p3 = p[(i + 2) % len]
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 *
        (2 * b +
          (-a + c) * t +
          (2 * a - 5 * b + 4 * c - d) * t2 +
          (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  return out
}

function inside(poly: ReadonlyArray<Pt>, x: number, y: number): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      hit = !hit
  }
  return hit
}

function bounds(poly: ReadonlyArray<Pt>): [number, number, number, number] {
  const xs = poly.map((p) => p[0])
  const ys = poly.map((p) => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

type Fur = {
  /** The shape's control points (as for `blob`). */
  shape: ReadonlyArray<Pt>
  /** Darkest to lightest. */
  palette: ReadonlyArray<string>
  /** 0 (dark) to 1 (light) at (x, y). */
  tone: (x: number, y: number) => number
  /** The way the fur lies at (x, y), in radians. */
  dir: (x: number, y: number) => number
  count: number
  len: [number, number]
  width: [number, number]
  /** Tufts sticking out past the edge. */
  edge?: number
  edgeLen?: [number, number]
  /** Which edge points get tufts. */
  edgeWhere?: (x: number, y: number) => boolean
  opacity?: number
  jitter?: number
}

/** Many short, curved strokes over a shape, grouped by color. */
function fur(rand: Rng, f: Fur): string {
  const poly = outline(f.shape)
  const [x0, y0, x1, y1] = bounds(poly)
  const groups = new Map<string, string>()
  const jitter = f.jitter ?? 0.12
  const stroke = (x: number, y: number, a: number, len: number, w: number) => {
    const t = Math.max(0, Math.min(0.999, f.tone(x, y) + wobble(rand) * jitter))
    const c = f.palette[Math.floor(t * f.palette.length)]
    const bend = wobble(rand) * len * 0.25
    const ex = Math.cos(a) * len
    const ey = Math.sin(a) * len
    const cx = ex / 2 - Math.sin(a) * bend
    const cy = ey / 2 + Math.cos(a) * bend
    const key = `${c}|${n(w * 2, 0)}`
    groups.set(
      key,
      (groups.get(key) ?? '') +
        `M${n(x)} ${n(y)}q${n(cx)} ${n(cy)} ${n(ex)} ${n(ey)}`,
    )
  }
  let placed = 0
  for (let i = 0; placed < f.count && i < f.count * 20; i++) {
    const x = between(rand, x0, x1)
    const y = between(rand, y0, y1)
    if (!inside(poly, x, y)) continue
    placed++
    stroke(
      x,
      y,
      f.dir(x, y) + wobble(rand) * 0.35,
      between(rand, f.len[0], f.len[1]),
      between(rand, f.width[0], f.width[1]),
    )
  }
  // Tufts along the edge, leaning outward.
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2]
  for (let i = 0; i < (f.edge ?? 0); i++) {
    const k = Math.floor(rand() * poly.length)
    const [px, py] = poly[k]
    if (f.edgeWhere && !f.edgeWhere(px, py)) continue
    const [ax, ay] = poly[(k - 1 + poly.length) % poly.length]
    const [bx, by] = poly[(k + 1) % poly.length]
    let nx = by - ay
    let ny = -(bx - ax)
    const l = Math.hypot(nx, ny) || 1
    nx /= l
    ny /= l
    if (nx * (px - cx) + ny * (py - cy) < 0) {
      nx = -nx
      ny = -ny
    }
    const flow = f.dir(px, py)
    const ox = nx + Math.cos(flow) * 0.8
    const oy = ny + Math.sin(flow) * 0.8
    const a = Math.atan2(oy, ox) + wobble(rand) * 0.4
    const len = between(rand, ...(f.edgeLen ?? f.len))
    stroke(
      px - Math.cos(a) * len * 0.35,
      py - Math.sin(a) * len * 0.35,
      a,
      len,
      between(rand, f.width[0], f.width[1]) * 0.8,
    )
  }
  let out = ''
  for (const [key, d] of groups) {
    const [c, w] = key.split('|')
    out += `<path d="${d}" stroke="${c}" stroke-width="${n(Number(w) / 2)}"/>`
  }
  return `<g fill="none" stroke-linecap="round" opacity="${f.opacity ?? 1}">${out}</g>`
}

/** Head-local coordinates: (u, v) in head radii, v down, turned by `tilt`. */
function frame(cx: number, cy: number, r: number, tilt: number) {
  const t = (tilt * Math.PI) / 180
  const cos = Math.cos(t)
  const sin = Math.sin(t)
  const to = (u: number, v: number): Pt => [
    cx + r * (u * cos - v * sin),
    cy + r * (u * sin + v * cos),
  ]
  const from = (x: number, y: number): Pt => {
    const dx = (x - cx) / r
    const dy = (y - cy) / r
    return [dx * cos + dy * sin, -dx * sin + dy * cos]
  }
  const pts = (list: ReadonlyArray<Pt>) => list.map(([u, v]) => to(u, v))
  return { to, from, pts, r, tilt: t }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** A meadow: green base, leaves and lots of sunlit blades. */
function meadow(
  rand: Rng,
  w: number,
  h: number,
  base: string,
  greens: ReadonlyArray<string>,
  lights: ReadonlyArray<string>,
  blades: number,
  bladeLen: [number, number],
) {
  const box: [number, number, number, number] = [-20, -20, w + 20, h + 40]
  return (
    `<rect width="${w}" height="${h}" fill="${base}"/>` +
    `<g filter="url(#soft)">${leaves(rand, box, greens, Math.round(blades * 0.35), [bladeLen[0], bladeLen[1] * 1.3], [0.12, 0.25])}</g>` +
    grass(rand, box, greens, blades, bladeLen, [2, 4.2], -8, 40) +
    grass(
      rand,
      box,
      lights,
      Math.round(blades * 0.45),
      [bladeLen[0] * 0.8, bladeLen[1]],
      [1.6, 3.2],
      -8,
      40,
    )
  )
}

/** White daisies with yellow middles, by ring id prefix. */
function daisyDefs(rand: Rng, k: number) {
  let defs =
    petalGradient('dz', [
      [0, '#e6dcc0'],
      [0.2, '#fbf8f0'],
      [1, '#ffffff'],
    ]) +
    petalGradient('dzBack', [
      [0, '#cfc4a8'],
      [0.3, '#ebe6da'],
      [1, '#f6f2ea'],
    ]) +
    petalGradient('dzTip', [
      [0, '#e6dcc0'],
      [0.25, '#fbf8f0'],
      [0.8, '#fbf1f1'],
      [1, '#f0c4cf'],
    ]) +
    `<radialGradient id="dzGold" cx=".4" cy=".38"><stop offset="0" stop-color="#ffe066"/>` +
    `<stop offset=".6" stop-color="#f6bf22"/><stop offset="1" stop-color="#d98e12"/></radialGradient>`
  const ids: Array<string> = []
  for (let i = 0; i < k; i++) {
    const count = 20 + Math.floor(rand() * 8)
    const id = `dz${i}`
    ids.push(id)
    defs +=
      `<g id="${id}">` +
      ring(rand, count, 28, 5.6, 'url(#dzBack)', '#cfc8ba', 180 / count, 0.4) +
      ring(
        rand,
        count,
        30,
        6.2,
        `url(#${i % 3 === 0 ? 'dzTip' : 'dz'})`,
        '#d8d1c4',
        0,
        0.4,
      ) +
      `</g>`
  }
  const middle =
    `<circle r="10" fill="url(#dzGold)"/>` +
    `<circle r="9" fill="none" stroke="#ffe9a0" stroke-width="1.4" stroke-dasharray="1 1.3" opacity=".8"/>` +
    `<circle cx="-2.6" cy="-3" r="3.4" fill="#fff6c8" opacity=".4"/>`
  return { defs, ids, middle }
}

export function sleepyCat() {
  const W = 1056
  const H = 1900
  const rand = rng(41)
  const head = frame(642, 1168, 196, -14)
  const face = (u: number, v: number) => head.to(u, v)

  // The body, under and to the right of the head, off the bottom.
  const body: Array<Pt> = [
    [540, 1300],
    [450, 1360],
    [382, 1450],
    [352, 1560],
    [318, 1640],
    [262, 1730],
    [236, 1850],
    [250, 1990],
    [1110, 1990],
    [1110, 1110],
    [1030, 1050],
    [930, 1060],
    [860, 1190],
    [770, 1310],
  ]
  // Its right foreleg, reaching off to the right.
  const arm: Array<Pt> = [
    [790, 1440],
    [850, 1362],
    [940, 1326],
    [1010, 1316],
    [1052, 1336],
    [1068, 1388],
    [1046, 1440],
    [990, 1464],
    [900, 1480],
    [836, 1480],
  ]
  const headShape = head.pts([
    [0, -1.02],
    [0.5, -0.92],
    [0.92, -0.52],
    [1.12, 0.02],
    [1.04, 0.42],
    [0.72, 0.8],
    [0.3, 0.98],
    [-0.1, 1.0],
    [-0.55, 0.88],
    [-0.95, 0.5],
    [-1.1, 0.0],
    [-0.92, -0.52],
    [-0.5, -0.92],
  ])
  const earL = head.pts([
    [-1.0, -0.38],
    [-1.08, -0.9],
    [-0.86, -1.32],
    [-0.5, -1.1],
    [-0.26, -0.86],
  ])
  const earR = head.pts([
    [0.3, -0.9],
    [0.62, -1.24],
    [0.98, -1.26],
    [1.1, -0.82],
    [1.0, -0.36],
  ])
  const earInL = head.pts([
    [-0.88, -0.52],
    [-0.92, -0.92],
    [-0.8, -1.16],
    [-0.56, -1.0],
    [-0.42, -0.84],
  ])
  const earInR = head.pts([
    [0.42, -0.9],
    [0.66, -1.12],
    [0.92, -1.12],
    [0.98, -0.8],
    [0.9, -0.5],
  ])

  const sun = noise2(3, 260)
  const density = noise2(12, 180)
  const daisies = daisyDefs(rand, 6)

  const defs =
    paintDefs(9, 4) +
    blur('soft', 1.4) +
    blur('shadow', 4) +
    blur('mask', 20) +
    blur('maskSoft', 34) +
    blur('catShadow', 22) +
    blur('wedge', 60) +
    blur('furSoft', 3) +
    `<filter id="strokeSoft" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="30"/></filter>` +
    blur('patch', 50) +
    daisies.defs +
    `<radialGradient id="bodyBase" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="#fbf2e4"/>` +
    `<stop offset=".55" stop-color="#efdfc9"/><stop offset="1" stop-color="#d4bfa6"/></radialGradient>` +
    `<linearGradient id="armBase" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf3e6"/>` +
    `<stop offset=".6" stop-color="#e9dac4"/><stop offset="1" stop-color="#bfa98f"/></linearGradient>` +
    `<radialGradient id="headBase" cx=".45" cy=".55" r=".7"><stop offset="0" stop-color="#fffaf1"/>` +
    `<stop offset=".7" stop-color="#f1e6d6"/><stop offset="1" stop-color="#d9c9b5"/></radialGradient>` +
    `<radialGradient id="noseG" cx=".4" cy=".3"><stop offset="0" stop-color="#f6c3c6"/>` +
    `<stop offset="1" stop-color="#d9848e"/></radialGradient>` +
    `<radialGradient id="sunG" cx=".9" cy=".25" r="1"><stop offset="0" stop-color="#fff4cf" stop-opacity=".42"/>` +
    `<stop offset=".5" stop-color="#ffe9b8" stop-opacity=".14"/><stop offset="1" stop-color="#ffe9b8" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vig" cx=".55" cy=".5" r=".8"><stop offset=".55" stop-color="#0c1a0a" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="#0c1a0a" stop-opacity=".45"/></radialGradient>`

  // Grass and daisies, more of them up and to the left.
  const ground = meadow(
    rand,
    W,
    H,
    '#3f7a26',
    ['#2f6420', '#3d7a2a', '#4b8c32', '#5a9a3a', '#356d24'],
    ['#7fba48', '#93c95a', '#a6d46a', '#6aa83c'],
    3600,
    [34, 80],
  )
  const bodyPoly = outline(body)
  const headPoly = outline(headShape)
  const armPoly = outline(arm)
  const underCat = (x: number, y: number) =>
    inside(bodyPoly, x, y) || inside(headPoly, x, y) || inside(armPoly, x, y)
  const patchNoise = noise2(21, 200)
  let patches = ''
  for (let i = 0; i < 70; i++) {
    const x = between(rand, -50, W + 50)
    const y = between(rand, -50, H + 50)
    const p = patchNoise(x, y)
    patches += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(between(rand, 80, 180))}" ry="${n(between(rand, 60, 140))}" fill="${p > 0.5 ? '#c6eb7e' : '#163d10'}" opacity="${n(between(rand, 0.15, 0.3), 2)}"/>`
  }
  const flowers = field({
    rand,
    w: W,
    h: H,
    gap: (x, y) => {
      const d = density(x, y)
      const far = x / W + (y / H) * 0.9
      if (d < 0.18) return 0
      return 34 + far * 46 - d * 10
    },
    size: () => between(rand, 0.5, 0.78),
    kind: () => ({ rings: daisies.ids, middle: daisies.middle }),
    sideways: 0.3,
    skip: (x, y) => underCat(x, y - 10),
    tries: 22000,
  })

  // Shade from something tall, up in the top left corner.
  const wedge = `<path d="M-80 -80L470 -80Q300 260 -80 820Z" fill="#0b1d0e" opacity=".82" filter="url(#wedge)"/>`

  // Cream fur, lit from the top left.
  const cream = [
    '#b59f88',
    '#c9b39b',
    '#d9c6ae',
    '#e7d7c2',
    '#f2e6d6',
    '#f9f1e6',
    '#fffbf4',
  ]
  const mask = [
    '#4a3b33',
    '#5e4c42',
    '#735f53',
    '#8b766a',
    '#a39083',
    '#bcab9e',
  ]
  const away = (cx: number, cy: number) => (x: number, y: number) =>
    Math.atan2(y - cy, x - cx)
  const g = (
    x: number,
    y: number,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
  ) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))
  const bodyTone = (x: number, y: number) =>
    0.5 +
    0.15 * sun(x, y) +
    0.35 * g(x, y, 640, 1560, 200, 150) +
    0.2 * g(x, y, 520, 1760, 160, 220) -
    0.4 * g(x, y, 330, 1700, 90, 320) -
    0.35 * g(x, y, 650, 1380, 200, 60) -
    0.3 * g(x, y, 860, 1700, 70, 260) -
    0.25 * g(x, y, 1010, 1160, 140, 120)
  const bodyFur = fur(rand, {
    shape: body,
    palette: cream,
    tone: bodyTone,
    dir: away(640, 1150),
    count: 2200,
    len: [20, 44],
    width: [4, 8],
    edge: 520,
    edgeLen: [14, 30],
    edgeWhere: (x, y) => x < 1080 && y < 1900,
    opacity: 0.75,
    jitter: 0.07,
  })
  const bodyFurSoft = fur(rand, {
    shape: body,
    palette: cream,
    tone: bodyTone,
    dir: away(640, 1150),
    count: 2200,
    len: [30, 60],
    width: [8, 14],
    opacity: 1,
  })
  const armFur = fur(rand, {
    shape: arm,
    palette: cream,
    tone: (_, y) => 0.3 + 0.55 * smooth(1500, 1330, y),
    dir: () => -0.25,
    count: 1000,
    len: [16, 34],
    width: [4, 7.5],
    edge: 300,
    edgeLen: [10, 22],
    opacity: 0.85,
    jitter: 0.07,
  })
  // Toes at the end of the paw.
  const toes =
    `<g fill="none" stroke="#a89077" stroke-width="4" stroke-linecap="round" opacity=".7">` +
    `<path d="M1030 1362q16 4 26 0"/><path d="M1036 1400q16 2 26 -4"/><path d="M1024 1434q14 0 22 -8"/></g>` +
    `<g fill="#fffaf2" opacity=".55" filter="url(#shadow)"><circle cx="1040" cy="1346" r="14"/><circle cx="1052" cy="1382" r="15"/><circle cx="1044" cy="1418" r="14"/></g>`

  // The face: darker mask around the eyes and on top, a white blaze between.
  const maskAt = (x: number, y: number) => {
    const [u, v] = head.from(x, y)
    const eyes = Math.max(
      Math.exp(-((u + 0.42) ** 2 / 0.11 + (v + 0.06) ** 2 / 0.04)),
      Math.exp(-((u - 0.44) ** 2 / 0.11 + (v + 0.08) ** 2 / 0.04)),
    )
    const top = smooth(-0.3, -0.7, v)
    const blaze =
      Math.abs(u) < 0.07 + Math.max(0, v + 0.55) * 0.32 && v > -0.62 ? 1 : 0
    const cheeks =
      smooth(0.7, 1, Math.abs(u)) *
      smooth(-0.3, 0, v) *
      smooth(0.4, 0.1, v) *
      0.35
    return Math.min(1, Math.max(eyes * 1.1, top, cheeks)) * (1 - blaze)
  }
  const headFur = (() => {
    // Each stroke picks the mask or cream palette by how masked it is.
    const poly = headPoly
    const [x0, y0, x1, y1] = bounds(poly)
    const lightStrokes: Array<Pt> = []
    const darkStrokes: Array<Pt> = []
    for (
      let i = 0;
      i < 20000 && lightStrokes.length + darkStrokes.length < 3200;
      i++
    ) {
      const x = between(rand, x0, x1)
      const y = between(rand, y0, y1)
      if (!inside(poly, x, y)) continue
      ;(rand() < maskAt(x, y) ? darkStrokes : lightStrokes).push([x, y])
    }
    const nose = face(0, 0.3)
    const flow = (x: number, y: number) => Math.atan2(y - nose[1], x - nose[0])
    const draw = (
      points: Array<Pt>,
      palette: ReadonlyArray<string>,
      tone: (x: number, y: number) => number,
    ) => {
      const groups = new Map<string, string>()
      for (const [x, y] of points) {
        const t = Math.max(0, Math.min(0.999, tone(x, y) + wobble(rand) * 0.08))
        const c = palette[Math.floor(t * palette.length)]
        const [u, v] = head.from(x, y)
        const dist = Math.hypot(u, v - 0.3)
        const a = flow(x, y) + wobble(rand) * 0.35
        const len = between(rand, 0.6, 1.1) * (5 + 20 * smooth(0.15, 1.1, dist))
        const bend = wobble(rand) * len * 0.3
        const ex = Math.cos(a) * len
        const ey = Math.sin(a) * len
        const w = n(between(rand, 2.4, 4.6) * 2, 0)
        const key = `${c}|${w}`
        groups.set(
          key,
          (groups.get(key) ?? '') +
            `M${n(x)} ${n(y)}q${n(ex / 2 - Math.sin(a) * bend)} ${n(ey / 2 + Math.cos(a) * bend)} ${n(ex)} ${n(ey)}`,
        )
      }
      let out = ''
      for (const [key, d] of groups) {
        const [c, w] = key.split('|')
        out += `<path d="${d}" stroke="${c}" stroke-width="${n(Number(w) / 2)}"/>`
      }
      return out
    }
    const headTone = (x: number, y: number) => {
      const [u, v] = head.from(x, y)
      return 0.55 + 0.3 * smooth(0.8, -0.2, v) - 0.2 * smooth(0.5, 1, u)
    }
    const strokes =
      draw(lightStrokes, cream, headTone) +
      draw(
        darkStrokes,
        mask,
        (x, y) => 0.35 + 0.45 * (1 - maskAt(x, y)) + 0.1 * sun(x, y),
      )
    return (
      `<g fill="none" stroke-linecap="round" filter="url(#furSoft)" opacity=".9">${strokes}</g>` +
      `<g fill="none" stroke-linecap="round" opacity=".75">${strokes}</g>`
    )
  })()
  const headEdge = fur(rand, {
    shape: headShape,
    palette: cream,
    tone: (x, y) => 0.4 + 0.5 * (1 - maskAt(x, y)) * 0.9,
    dir: away(...face(0, 0.2)),
    count: 0,
    len: [18, 34],
    width: [2.5, 4.5],
    edge: 260,
    edgeLen: [10, 22],
    opacity: 0.8,
    edgeWhere: (x, y) => head.from(x, y)[1] > -0.1,
  })

  const ears =
    `<path d="${blob(earL)}" fill="#4d3d34"/>` +
    `<path d="${blob(earR)}" fill="#55443a"/>` +
    `<path d="${blob(earInL)}" fill="#8d7769" opacity=".8" filter="url(#shadow)"/>` +
    `<path d="${blob(earInR)}" fill="#937d6e" opacity=".8" filter="url(#shadow)"/>` +
    fur(rand, {
      shape: earL,
      palette: mask,
      tone: () => 0.35,
      dir: away(...face(0, 0)),
      count: 160,
      len: [10, 22],
      width: [2, 3.5],
      edge: 90,
      edgeLen: [10, 24],
    }) +
    fur(rand, {
      shape: earR,
      palette: mask,
      tone: () => 0.4,
      dir: away(...face(0, 0)),
      count: 160,
      len: [10, 22],
      width: [2, 3.5],
      edge: 90,
      edgeLen: [10, 24],
    }) +
    // Pale tufts inside the ears.
    fur(rand, {
      shape: earInL,
      palette: ['#c9b8aa', '#e2d6cb', '#f3ece4'],
      tone: () => 0.5,
      dir: away(...face(-0.2, -0.3)),
      count: 60,
      len: [14, 26],
      width: [1.2, 2.2],
      jitter: 0.4,
    })

  // Darker mask under the strokes, so gaps read as fur.
  const [el, er] = [face(-0.42, -0.04), face(0.44, -0.06)]
  const deg = (head.tilt * 180) / Math.PI
  const maskBase =
    `<g filter="url(#mask)">` +
    `<ellipse cx="${n(el[0])}" cy="${n(el[1])}" rx="${n(0.4 * head.r)}" ry="${n(0.27 * head.r)}" transform="rotate(${n(deg - 8)} ${n(el[0])} ${n(el[1])})" fill="#6a574b"/>` +
    `<ellipse cx="${n(er[0])}" cy="${n(er[1])}" rx="${n(0.4 * head.r)}" ry="${n(0.27 * head.r)}" transform="rotate(${n(deg + 8)} ${n(er[0])} ${n(er[1])})" fill="#6a574b"/>` +
    `<path d="${blob(
      head.pts([
        [-0.85, -0.45],
        [-0.4, -0.95],
        [0.4, -0.97],
        [0.86, -0.5],
        [0.3, -0.62],
        [0, -0.55],
        [-0.3, -0.6],
      ]),
    )}" fill="#5e4c41"/>` +
    `</g>` +
    `<path d="${blob(
      head.pts([
        [0, -0.6],
        [0.12, -0.3],
        [0.24, 0.1],
        [0.3, 0.42],
        [0, 0.55],
        [-0.3, 0.42],
        [-0.24, 0.1],
        [-0.12, -0.3],
      ]),
    )}" fill="#fffaf2" filter="url(#mask)" opacity=".95"/>`

  // Closed eyes, nose, mouth and whiskers.
  const lid = (u0: number, v0: number, u1: number, v1: number, sag: number) => {
    const a = face(u0, v0)
    const b = face(u1, v1)
    const m = face((u0 + u1) / 2, (v0 + v1) / 2 + sag)
    return curve([a, m, b])
  }
  const features =
    `<g fill="none" stroke-linecap="round">` +
    `<path d="${lid(-0.62, -0.02, -0.2, -0.06, 0.07)}" stroke="#2c211c" stroke-width="5.5"/>` +
    `<path d="${lid(0.24, -0.08, 0.64, -0.06, 0.07)}" stroke="#2c211c" stroke-width="5.5"/>` +
    `<path d="${lid(-0.6, 0.02, -0.22, -0.02, 0.07)}" stroke="#a89282" stroke-width="2.5" opacity=".6"/>` +
    `<path d="${lid(0.26, -0.04, 0.62, -0.02, 0.07)}" stroke="#a89282" stroke-width="2.5" opacity=".6"/>` +
    `</g>` +
    // Puffy whisker pads.
    `<g filter="url(#shadow)">` +
    `<ellipse cx="${n(face(-0.15, 0.42)[0])}" cy="${n(face(-0.15, 0.42)[1])}" rx="${n(0.19 * head.r)}" ry="${n(0.15 * head.r)}" fill="#fffdf8"/>` +
    `<ellipse cx="${n(face(0.15, 0.41)[0])}" cy="${n(face(0.15, 0.41)[1])}" rx="${n(0.19 * head.r)}" ry="${n(0.15 * head.r)}" fill="#fffdf8"/>` +
    `</g>` +
    `<path d="${blob(
      head.pts([
        [-0.11, 0.23],
        [0, 0.22],
        [0.11, 0.22],
        [0.06, 0.3],
        [0, 0.34],
        [-0.06, 0.3],
      ]),
    )}" fill="url(#noseG)" stroke="#c46f7a" stroke-width="1.5"/>` +
    `<ellipse cx="${n(face(-0.03, 0.25)[0])}" cy="${n(face(-0.03, 0.25)[1])}" rx="5" ry="3" fill="#ffe4e4" opacity=".7"/>` +
    `<path d="${curve([face(0, 0.34), face(0, 0.4)])}${curve([face(0, 0.4), face(-0.07, 0.46), face(-0.15, 0.44)])}${curve([face(0, 0.4), face(0.07, 0.46), face(0.15, 0.43)])}" fill="none" stroke="#9a6a66" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="${blob(
      head.pts([
        [-0.05, 0.45],
        [0.05, 0.45],
        [0.04, 0.52],
        [-0.04, 0.52],
      ]),
    )}" fill="#e88f98" opacity=".85"/>` +
    // Whiskers, fanning out.
    `<g fill="none" stroke="#fffaf0" stroke-width="1.8" stroke-linecap="round" opacity=".85">` +
    [-1, 1]
      .map((side) =>
        [0, 1, 2, 3, 4]
          .map((i) => {
            const s = face(side * 0.2, 0.38 + i * 0.03)
            const m = face(side * 0.75, 0.3 + i * 0.12 + wobble(rand) * 0.03)
            const e = face(side * (1.35 + rand() * 0.2), 0.2 + i * 0.22)
            return `<path d="${curve([s, m, e])}"/>`
          })
          .join(''),
      )
      .join('') +
    `</g>`

  const catShadow =
    `<g filter="url(#catShadow)" fill="#0c200a" opacity=".55" transform="translate(-18 22)">` +
    `<path d="${blob(body)}"/><path d="${blob(headShape)}"/><path d="${blob(arm)}"/></g>`

  const folds =
    `<g filter="url(#maskSoft)" fill="#9c8268" opacity=".55">` +
    `<ellipse cx="320" cy="1720" rx="80" ry="300" transform="rotate(20 320 1720)"/>` +
    `<ellipse cx="660" cy="1385" rx="210" ry="50" transform="rotate(-10 660 1385)"/>` +
    `<ellipse cx="870" cy="1720" rx="60" ry="260" transform="rotate(-12 870 1720)"/>` +
    `<ellipse cx="1020" cy="1150" rx="130" ry="100" fill="#8f8a86"/>` +
    `</g>` +
    `<ellipse cx="620" cy="1580" rx="190" ry="150" fill="#fff9ef" opacity=".7" filter="url(#maskSoft)"/>`
  const cat =
    catShadow +
    `<path d="${blob(body)}" fill="url(#bodyBase)"/>` +
    folds +
    `<g filter="url(#furSoft)" opacity=".8">${bodyFurSoft}</g>` +
    bodyFur +
    `<path d="${blob(arm)}" fill="url(#armBase)"/>` +
    // A soft shadow where the leg crosses the chest.
    `<path d="${curve([
      [800, 1490],
      [900, 1508],
      [990, 1488],
      [1050, 1452],
    ])}" stroke="#8f7862" stroke-width="44" fill="none" opacity=".5" filter="url(#strokeSoft)"/>` +
    armFur +
    toes +
    ears +
    `<path d="${blob(headShape)}" fill="url(#headBase)"/>` +
    maskBase +
    headFur +
    headEdge +
    features

  const body2 =
    `<g filter="url(#paint)">` +
    ground +
    `<g filter="url(#patch)">${patches}</g>` +
    `<g filter="url(#shadow)" fill="#0f2a0b" opacity=".5">${flowers.shadows}</g>` +
    flowers.blooms +
    wedge +
    cat +
    `</g>` +
    `<rect width="${W}" height="${H}" fill="url(#sunG)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `<rect width="${W}" height="${H}" fill="#ffd7a8" opacity=".06"/>` +
    paintOver(W, H, 0.3, 0.06)

  return svg(W, H, defs, body2)
}

/**
 * Short face fur over a head: each stroke takes its palette and tone from
 * `look`, and is shorter near `from` (the nose).
 */
function faceFur(
  rand: Rng,
  poly: ReadonlyArray<Pt>,
  head: ReturnType<typeof frame>,
  from: [number, number],
  count: number,
  scale: number,
  look: (
    x: number,
    y: number,
  ) => { palette: ReadonlyArray<string>; tone: number },
) {
  const [x0, y0, x1, y1] = bounds(poly)
  const nose = head.to(...from)
  const groups = new Map<string, string>()
  let placed = 0
  for (let i = 0; i < count * 8 && placed < count; i++) {
    const x = between(rand, x0, x1)
    const y = between(rand, y0, y1)
    if (!inside(poly, x, y)) continue
    placed++
    const { palette, tone } = look(x, y)
    const t = Math.max(0, Math.min(0.999, tone + wobble(rand) * 0.08))
    const c = palette[Math.floor(t * palette.length)]
    const [u, v] = head.from(x, y)
    const dist = Math.hypot(u - from[0], v - from[1])
    const a = Math.atan2(y - nose[1], x - nose[0]) + wobble(rand) * 0.35
    const len =
      between(rand, 0.6, 1.1) * (4 + 18 * smooth(0.15, 1.1, dist)) * scale
    const bend = wobble(rand) * len * 0.3
    const ex = Math.cos(a) * len
    const ey = Math.sin(a) * len
    const w = n(between(rand, 2.2, 4.2) * scale * 2, 0)
    const key = `${c}|${w}`
    groups.set(
      key,
      (groups.get(key) ?? '') +
        `M${n(x)} ${n(y)}q${n(ex / 2 - Math.sin(a) * bend)} ${n(ey / 2 + Math.cos(a) * bend)} ${n(ex)} ${n(ey)}`,
    )
  }
  let out = ''
  for (const [key, d] of groups) {
    const [c, w] = key.split('|')
    out += `<path d="${d}" stroke="${c}" stroke-width="${n(Number(w) / 2)}"/>`
  }
  return (
    `<g fill="none" stroke-linecap="round" filter="url(#furSoft)" opacity=".9">${out}</g>` +
    `<g fill="none" stroke-linecap="round" opacity=".8">${out}</g>`
  )
}

export function sunbathingCat() {
  const W = 736
  const H = 1308
  const rand = rng(52)
  const head = frame(492, 588, 128, -8)
  const face = (u: number, v: number) => head.to(u, v)
  const sun = noise2(5, 180)
  const stripeNoise = noise2(19, 60)
  const g = (
    x: number,
    y: number,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
  ) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))

  const orange = [
    '#8e4b1d',
    '#a85d26',
    '#c0712f',
    '#d3883d',
    '#e19f53',
    '#ebb56c',
    '#f4ca8a',
    '#f9dcaa',
  ]
  const white = [
    '#bdb2a4',
    '#d6cdc1',
    '#e9e2d8',
    '#f5f0e8',
    '#fbf8f2',
    '#fffdf9',
  ]

  const body: Array<Pt> = [
    [400, 680],
    [350, 760],
    [330, 880],
    [345, 1010],
    [372, 1140],
    [392, 1260],
    [396, 1340],
    [780, 1340],
    [780, 740],
    [720, 700],
    [640, 690],
    [590, 700],
  ]
  // The raised paw, reaching out to the left.
  const armUp: Array<Pt> = [
    [452, 706],
    [380, 690],
    [310, 676],
    [256, 676],
    [216, 700],
    [212, 744],
    [246, 776],
    [312, 786],
    [384, 806],
    [446, 834],
  ]
  // The other paw, folded on the chest.
  const armFold: Array<Pt> = [
    [692, 716],
    [726, 800],
    [704, 872],
    [646, 926],
    [592, 966],
    [546, 958],
    [528, 914],
    [556, 870],
    [614, 820],
    [648, 760],
  ]
  const headShape = head.pts([
    [0, -1.0],
    [0.55, -0.9],
    [0.95, -0.5],
    [1.1, 0.05],
    [1.0, 0.45],
    [0.68, 0.78],
    [0.25, 0.95],
    [-0.2, 0.96],
    [-0.62, 0.8],
    [-0.98, 0.45],
    [-1.1, 0.0],
    [-0.95, -0.5],
    [-0.52, -0.9],
  ])
  const earL = head.pts([
    [-1.02, -0.3],
    [-1.1, -0.86],
    [-1.0, -1.36],
    [-0.86, -1.4],
    [-0.56, -1.12],
    [-0.26, -0.84],
  ])
  const earR = head.pts([
    [0.26, -0.86],
    [0.62, -1.16],
    [1.02, -1.32],
    [1.12, -1.24],
    [1.16, -0.76],
    [1.06, -0.28],
  ])
  const earInL = head.pts([
    [-0.9, -0.5],
    [-0.98, -0.9],
    [-0.92, -1.24],
    [-0.8, -1.24],
    [-0.58, -1.02],
    [-0.42, -0.84],
  ])
  const earInR = head.pts([
    [0.42, -0.86],
    [0.68, -1.08],
    [0.98, -1.2],
    [1.04, -0.84],
    [0.98, -0.44],
  ])

  // Where the fur is white: muzzle, chin, chest and belly, and the paws.
  const muzzle = (x: number, y: number) => {
    const [u, v] = head.from(x, y)
    return Math.max(
      g(u, v, -0.2, 0.34, 0.5, 0.3),
      g(u, v, -0.15, 0.7, 0.45, 0.35),
      0.6 * g(u, v, -0.45, 0.18, 0.28, 0.2),
    )
  }
  const chest = (x: number, y: number) => {
    const t = Math.max(0, Math.min(1, (y - 680) / 660))
    const cx = 470 + t * 120
    const half = 55 + t * 75
    return smooth(half + 30, half - 20, Math.abs(x - cx)) * smooth(650, 720, y)
  }
  const paws = (x: number, y: number) =>
    Math.max(smooth(300, 262, x) * (y < 800 ? 1 : 0), g(x, y, 566, 930, 48, 40))
  const isWhite = (x: number, y: number) =>
    Math.max(muzzle(x, y), chest(x, y), paws(x, y))

  // Tabby stripes: bands across the body, the legs and the forehead.
  const stripes = (x: number, y: number) => {
    const [u, v] = head.from(x, y)
    const wob = (stripeNoise(x, y) - 0.5) * 3
    let s: number
    if (Math.hypot(u, v) < 1.15) {
      // Forehead lines running up from the eyes, and cheek lines.
      const fore = v < -0.25 ? Math.sin(u * 13 + wob) : -1
      const cheek =
        Math.abs(u) > 0.55 && v > -0.2 && v < 0.5 ? Math.sin(v * 16 + wob) : -1
      s = Math.max(fore, cheek)
    } else if (inside(outline(armUp), x, y)) {
      s = Math.sin(x / 13 + wob)
    } else {
      s = Math.sin((x * 0.35 + y) / 24 + wob)
    }
    return smooth(0.35, 0.85, s)
  }
  const light = (x: number, y: number) =>
    0.5 +
    0.2 * sun(x, y) +
    0.25 * g(x, y, 440, 560, 220, 200) -
    0.3 * smooth(560, 760, x) * smooth(620, 900, y)
  const look = (x: number, y: number) => {
    const wv = isWhite(x, y)
    if (rand() < wv)
      return { palette: white, tone: Math.min(0.95, light(x, y) + 0.1) }
    return {
      palette: orange,
      tone: Math.max(0.02, light(x, y) - 0.42 * stripes(x, y)),
    }
  }

  const daisies = daisyDefs(rand, 5)
  const density = noise2(14, 150)
  const bodyPoly = outline(body)
  const headPoly = outline(headShape)
  const upPoly = outline(armUp)
  const underCat = (x: number, y: number) =>
    inside(bodyPoly, x, y) ||
    inside(headPoly, x, y) ||
    inside(upPoly, x, y) ||
    inside(outline(earL), x, y) ||
    inside(outline(earR), x, y)
  const flowers = field({
    rand,
    w: W,
    h: H,
    gap: (x, y) => (density(x, y) < 0.35 ? 0 : 120 - density(x, y) * 40),
    size: (_, y) => between(rand, 0.68, 0.95) * (0.9 + (y / H) * 0.35),
    kind: () => ({ rings: daisies.ids, middle: daisies.middle }),
    sideways: 0.35,
    skip: (x, y) =>
      underCat(x, y) || underCat(x + 20, y + 20) || underCat(x - 20, y - 10),
    tries: 6000,
  })
  // Round buds, here and there.
  let buds = ''
  for (let i = 0; i < 16; i++) {
    const x = between(rand, 0, W)
    const y = between(rand, 0, H)
    if (underCat(x, y)) continue
    buds += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(between(rand, 6, 10))}" fill="url(#bud)"/>`
  }

  const defs =
    paintDefs(11, 4) +
    blur('soft', 1.4) +
    blur('shadow', 4) +
    blur('mask', 14) +
    blur('maskSoft', 26) +
    blur('catShadow', 18) +
    blur('furSoft', 2.4) +
    blur('patch', 45) +
    `<filter id="strokeSoft" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="14"/></filter>` +
    daisies.defs +
    `<radialGradient id="bud" cx=".4" cy=".35"><stop offset="0" stop-color="#f3e7a0"/><stop offset=".6" stop-color="#c8b45a"/><stop offset="1" stop-color="#7d7a34"/></radialGradient>` +
    `<radialGradient id="noseG" cx=".4" cy=".3"><stop offset="0" stop-color="#f7b3ae"/><stop offset="1" stop-color="#d27a78"/></radialGradient>` +
    `<linearGradient id="shadeTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d2a0c" stop-opacity=".75"/>` +
    `<stop offset=".2" stop-color="#0d2a0c" stop-opacity=".35"/><stop offset=".34" stop-color="#0d2a0c" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="sunG" cx=".25" cy=".55" r=".9"><stop offset="0" stop-color="#fff2c4" stop-opacity=".35"/>` +
    `<stop offset=".6" stop-color="#ffe9b8" stop-opacity=".08"/><stop offset="1" stop-color="#ffe9b8" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vig" cx=".5" cy=".5" r=".8"><stop offset=".55" stop-color="#0c1a0a" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="#0c1a0a" stop-opacity=".45"/></radialGradient>`

  const patchNoise = noise2(23, 160)
  let patches = ''
  for (let i = 0; i < 40; i++) {
    const x = between(rand, -50, W + 50)
    const y = between(rand, -50, H + 50)
    patches += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(between(rand, 60, 140))}" ry="${n(between(rand, 50, 110))}" fill="${patchNoise(x, y) > 0.5 ? '#c9ec80' : '#173e10'}" opacity="${n(between(rand, 0.15, 0.3), 2)}"/>`
  }
  const ground = meadow(
    rand,
    W,
    H,
    '#3c7a24',
    ['#2d6420', '#3a7829', '#488a31', '#57983a', '#336c23'],
    ['#7dbb46', '#92ca58', '#a8d76c', '#68a83b'],
    2600,
    [40, 96],
  )

  // Fur: soft gradient bases, then strokes.
  const bodyLook = (x: number, y: number) => look(x, y)
  const strokes = (
    shape: ReadonlyArray<Pt>,
    dir: (x: number, y: number) => number,
    count: number,
    len: [number, number],
    width: [number, number],
    edge: number,
    edgeLen: [number, number],
    edgeWhere?: (x: number, y: number) => boolean,
  ) => {
    // Split by palette so white and orange stay apart.
    const poly = outline(shape)
    const [x0, y0, x1, y1] = bounds(poly)
    const groups = new Map<string, string>()
    const add = (x: number, y: number, a: number, l: number, w: number) => {
      const { palette, tone } = bodyLook(x, y)
      const t = Math.max(0, Math.min(0.999, tone + wobble(rand) * 0.08))
      const c = palette[Math.floor(t * palette.length)]
      const bend = wobble(rand) * l * 0.28
      const ex = Math.cos(a) * l
      const ey = Math.sin(a) * l
      const key = `${c}|${n(w * 2, 0)}`
      groups.set(
        key,
        (groups.get(key) ?? '') +
          `M${n(x)} ${n(y)}q${n(ex / 2 - Math.sin(a) * bend)} ${n(ey / 2 + Math.cos(a) * bend)} ${n(ex)} ${n(ey)}`,
      )
    }
    let placed = 0
    for (let i = 0; i < count * 10 && placed < count; i++) {
      const x = between(rand, x0, x1)
      const y = between(rand, y0, y1)
      if (!inside(poly, x, y)) continue
      placed++
      add(
        x,
        y,
        dir(x, y) + wobble(rand) * 0.3,
        between(rand, ...len),
        between(rand, ...width),
      )
    }
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2]
    for (let i = 0; i < edge; i++) {
      const k = Math.floor(rand() * poly.length)
      const [px, py] = poly[k]
      if (edgeWhere && !edgeWhere(px, py)) continue
      const [ax, ay] = poly[(k - 1 + poly.length) % poly.length]
      const [bx, by] = poly[(k + 1) % poly.length]
      let nx = by - ay
      let ny = -(bx - ax)
      const l = Math.hypot(nx, ny) || 1
      nx /= l
      ny /= l
      if (nx * (px - cx) + ny * (py - cy) < 0) {
        nx = -nx
        ny = -ny
      }
      const f = dir(px, py)
      const a =
        Math.atan2(ny + Math.sin(f) * 0.8, nx + Math.cos(f) * 0.8) +
        wobble(rand) * 0.4
      const ll = between(rand, ...edgeLen)
      add(
        px - Math.cos(a) * ll * 0.35,
        py - Math.sin(a) * ll * 0.35,
        a,
        ll,
        between(rand, ...width) * 0.8,
      )
    }
    let out = ''
    for (const [key, d] of groups) {
      const [c, w] = key.split('|')
      out += `<path d="${d}" stroke="${c}" stroke-width="${n(Number(w) / 2)}"/>`
    }
    return (
      `<g fill="none" stroke-linecap="round" filter="url(#furSoft)" opacity=".85">${out}</g>` +
      `<g fill="none" stroke-linecap="round" opacity=".8">${out}</g>`
    )
  }
  const away = (cx: number, cy: number) => (x: number, y: number) =>
    Math.atan2(y - cy, x - cx)

  const bodyFur = strokes(
    body,
    away(492, 560),
    2600,
    [16, 34],
    [3, 6],
    420,
    [10, 22],
    (x, y) => x < 760 && y < 1320,
  )
  const upFur = strokes(
    armUp,
    () => Math.PI + 0.05,
    900,
    [12, 26],
    [3, 5.5],
    260,
    [8, 18],
  )
  const foldFur = strokes(
    armFold,
    () => 2.2,
    700,
    [12, 24],
    [3, 5.5],
    220,
    [8, 16],
  )
  const headFur = faceFur(rand, headPoly, head, [-0.2, 0.12], 3400, 0.8, look)
  const headEdge = strokes(
    headShape,
    away(...face(-0.2, 0.2)),
    0,
    [8, 16],
    [2, 4],
    260,
    [8, 18],
    (x, y) => head.from(x, y)[1] > -0.2,
  )

  const earFur =
    `<path d="${blob(earL)}" fill="#c47634"/>` +
    `<path d="${blob(earR)}" fill="#b86a2c"/>` +
    `<path d="${blob(earInL)}" fill="#f0c1a2" filter="url(#shadow)"/>` +
    `<path d="${blob(earInR)}" fill="#e7b393" filter="url(#shadow)"/>` +
    fur(rand, {
      shape: earL,
      palette: orange,
      tone: () => 0.55,
      dir: away(...face(0, 0)),
      count: 120,
      len: [8, 16],
      width: [2, 3.4],
      edge: 70,
      edgeLen: [6, 14],
    }) +
    fur(rand, {
      shape: earR,
      palette: orange,
      tone: () => 0.45,
      dir: away(...face(0, 0)),
      count: 120,
      len: [8, 16],
      width: [2, 3.4],
      edge: 70,
      edgeLen: [6, 14],
    }) +
    fur(rand, {
      shape: earInL,
      palette: ['#e8d8c8', '#f6ece2', '#fffaf4'],
      tone: () => 0.5,
      dir: away(...face(-0.3, -0.2)),
      count: 50,
      len: [10, 20],
      width: [1, 1.8],
      jitter: 0.4,
    }) +
    fur(rand, {
      shape: earInR,
      palette: ['#e8d8c8', '#f6ece2', '#fffaf4'],
      tone: () => 0.5,
      dir: away(...face(0.3, -0.2)),
      count: 50,
      len: [10, 20],
      width: [1, 1.8],
      jitter: 0.4,
    })

  // Base colors under the strokes.
  const base =
    `<path d="${blob(body)}" fill="#dc9a55"/>` +
    `<g filter="url(#maskSoft)"><path d="${blob([
      [470, 690],
      [540, 700],
      [600, 900],
      [660, 1340],
      [500, 1340],
      [440, 900],
    ])}" fill="#fbf4ea"/></g>` +
    `<g filter="url(#maskSoft)" opacity=".55"><ellipse cx="700" cy="1000" rx="90" ry="300" fill="#8e4b1d"/></g>`
  const headBase =
    `<path d="${blob(headShape)}" fill="#e3a45c"/>` +
    `<g filter="url(#mask)"><ellipse cx="${n(face(-0.2, 0.42)[0])}" cy="${n(face(-0.2, 0.42)[1])}" rx="${n(0.5 * head.r)}" ry="${n(0.42 * head.r)}" fill="#fbf5ec"/></g>`

  const lid = (u0: number, v0: number, u1: number, v1: number, sag: number) =>
    curve([
      face(u0, v0),
      face((u0 + u1) / 2, (v0 + v1) / 2 + sag),
      face(u1, v1),
    ])
  const features =
    `<g fill="none" stroke-linecap="round">` +
    `<path d="${lid(-0.74, -0.02, -0.32, -0.1, 0.08)}" stroke="#3a2212" stroke-width="4.2"/>` +
    `<path d="${lid(-0.02, -0.16, 0.4, -0.12, 0.08)}" stroke="#3a2212" stroke-width="4.2"/>` +
    `</g>` +
    `<g filter="url(#shadow)">` +
    `<ellipse cx="${n(face(-0.34, 0.3)[0])}" cy="${n(face(-0.34, 0.3)[1])}" rx="${n(0.2 * head.r)}" ry="${n(0.15 * head.r)}" fill="#fffdf8"/>` +
    `<ellipse cx="${n(face(-0.04, 0.29)[0])}" cy="${n(face(-0.04, 0.29)[1])}" rx="${n(0.2 * head.r)}" ry="${n(0.15 * head.r)}" fill="#fffdf8"/>` +
    `</g>` +
    `<path d="${blob(
      head.pts([
        [-0.31, 0.1],
        [-0.2, 0.08],
        [-0.08, 0.1],
        [-0.13, 0.18],
        [-0.19, 0.22],
        [-0.26, 0.18],
      ]),
    )}" fill="url(#noseG)" stroke="#bf6a66" stroke-width="1.2"/>` +
    `<path d="${curve([face(-0.19, 0.22), face(-0.19, 0.29)])}${curve([face(-0.19, 0.29), face(-0.27, 0.36), face(-0.37, 0.32)])}${curve([face(-0.19, 0.29), face(-0.11, 0.36), face(-0.01, 0.31)])}" fill="none" stroke="#8a5446" stroke-width="2.4" stroke-linecap="round"/>` +
    `<g fill="none" stroke="#fffaf0" stroke-width="1.4" stroke-linecap="round" opacity=".85">` +
    [-1, 1]
      .map((side) =>
        [0, 1, 2, 3]
          .map((i) => {
            const cx = side < 0 ? -0.36 : -0.02
            const s = face(cx + side * 0.12, 0.3 + i * 0.03)
            const m = face(
              cx + side * 0.6,
              0.24 + i * 0.1 + wobble(rand) * 0.03,
            )
            const e = face(cx + side * (1.25 + rand() * 0.2), 0.12 + i * 0.2)
            return `<path d="${curve([s, m, e])}"/>`
          })
          .join(''),
      )
      .join('') +
    `</g>` +
    // Eyebrow whiskers.
    `<g fill="none" stroke="#fffaf0" stroke-width="1.1" stroke-linecap="round" opacity=".7">` +
    `<path d="${curve([face(-0.5, -0.24), face(-0.7, -0.5), face(-0.8, -0.85)])}"/>` +
    `<path d="${curve([face(0.15, -0.3), face(0.25, -0.6), face(0.2, -0.95)])}"/></g>`

  const toes =
    `<g fill="none" stroke="#c9bdb0" stroke-width="2.6" stroke-linecap="round" opacity=".8">` +
    `<path d="M228 712q10 4 16 0"/><path d="M222 734q12 2 18 -2"/><path d="M228 756q10 0 16 -4"/>` +
    `<path d="M548 944q4 -10 0 -16"/><path d="M568 952q4 -10 0 -16"/></g>`

  const catShadow =
    `<g filter="url(#catShadow)" fill="#0c240a" opacity=".55" transform="translate(-14 16)">` +
    `<path d="${blob(body)}"/><path d="${blob(headShape)}"/><path d="${blob(armUp)}"/></g>`

  const cat =
    catShadow +
    base +
    bodyFur +
    `<path d="${blob(armUp)}" fill="#d98f48"/>` +
    `<g filter="url(#mask)"><ellipse cx="250" cy="732" rx="46" ry="46" fill="#fbf6ee"/></g>` +
    upFur +
    `<path d="${curve([
      [420, 830],
      [500, 860],
      [560, 850],
    ])}" stroke="#8e4b1d" stroke-width="24" fill="none" opacity=".35" filter="url(#strokeSoft)"/>` +
    `<path d="${blob(armFold)}" fill="#d98f48"/>` +
    `<path d="${curve([
      [540, 970],
      [620, 960],
      [700, 900],
      [730, 820],
    ])}" stroke="#7a3f18" stroke-width="22" fill="none" opacity=".45" filter="url(#strokeSoft)"/>` +
    foldFur +
    toes +
    earFur +
    headBase +
    headFur +
    headEdge +
    features

  const all =
    `<g filter="url(#paint)">` +
    ground +
    `<g filter="url(#patch)">${patches}</g>` +
    buds +
    `<g filter="url(#shadow)" fill="#0f2a0b" opacity=".5">${flowers.shadows}</g>` +
    flowers.blooms +
    `<rect width="${W}" height="${H}" fill="url(#shadeTop)"/>` +
    cat +
    `</g>` +
    `<rect width="${W}" height="${H}" fill="url(#sunG)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `<rect width="${W}" height="${H}" fill="#ffd7a8" opacity=".06"/>` +
    paintOver(W, H, 0.3, 0.06)

  return svg(W, H, defs, all)
}

export const ALL: Record<string, () => string> = {
  'sleepy-cat': sleepyCat,
  'sunbathing-cat': sunbathingCat,
}
