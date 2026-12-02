// Outdoor cats: a tabby looking at the mountains, a cat in a scarf in the snow.
import {
  between,
  blade,
  blob,
  blur,
  curve,
  n,
  noise2,
  paintDefs,
  paintOver,
  pick,
  rng,
  svg,
  wobble,
} from './lib.ts'
import type { Rng } from './lib.ts'

type Pt = [number, number]

function inside(poly: ReadonlyArray<Pt>, x: number, y: number): boolean {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

/** A smooth polygon from the control points, sampled, for inside tests. */
function sampled(points: ReadonlyArray<Pt>, steps = 8): Array<Pt> {
  const out: Array<Pt> = []
  const len = points.length
  for (let i = 0; i < len; i++) {
    const p0 = points[(i - 1 + len) % len]
    const p1 = points[i]
    const p2 = points[(i + 1) % len]
    const p3 = points[(i + 2) % len]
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

type FurOpts = {
  rand: Rng
  poly: ReadonlyArray<Pt>
  count: number
  color: (x: number, y: number) => string
  angle: (x: number, y: number) => number
  len: [number, number]
  width: [number, number]
}

/** Short strokes inside a shape, like brushed fur. */
function fur(o: FurOpts): string {
  const xs = o.poly.map((p) => p[0])
  const ys = o.poly.map((p) => p[1])
  const box = [
    Math.min(...xs),
    Math.min(...ys),
    Math.max(...xs),
    Math.max(...ys),
  ]
  let out = ''
  let made = 0
  for (let i = 0; i < o.count * 6 && made < o.count; i++) {
    const x = between(o.rand, box[0], box[2])
    const y = between(o.rand, box[1], box[3])
    if (!inside(o.poly, x, y)) continue
    made++
    const l = between(o.rand, o.len[0], o.len[1])
    out += `<path d="${blade(x, y, l, o.angle(x, y) + wobble(o.rand) * 14, wobble(o.rand) * l * 0.3, between(o.rand, o.width[0], o.width[1]))}" fill="${o.color(x, y)}"/>`
  }
  return out
}

/** Strokes along a shape's edge, pointing out, for a soft fluffy outline. */
function fluff(
  rand: Rng,
  poly: ReadonlyArray<Pt>,
  every: number,
  color: (x: number, y: number) => string,
  len: [number, number],
  width: [number, number],
  skip?: (x: number, y: number) => boolean,
): string {
  let out = ''
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1])
    let nx = (b[1] - a[1]) / seg
    let ny = -(b[0] - a[0]) / seg
    const mx = (a[0] + b[0]) / 2
    const my = (a[1] + b[1]) / 2
    if (inside(poly, mx + nx * 3, my + ny * 3)) {
      nx = -nx
      ny = -ny
    }
    for (let t = 0; t < seg; t += every * between(rand, 0.6, 1.4)) {
      const x = a[0] + ((b[0] - a[0]) * t) / seg - nx * between(rand, 1, 5)
      const y = a[1] + ((b[1] - a[1]) * t) / seg - ny * between(rand, 1, 5)
      if (skip?.(x, y)) continue
      // Blade angle: 0 is up, 90 is right.
      const ang = (Math.atan2(nx, -ny) * 180) / Math.PI
      const l = between(rand, len[0], len[1])
      out += `<path d="${blade(x, y, l, ang + wobble(rand) * 25, wobble(rand) * l * 0.4, between(rand, width[0], width[1]))}" fill="${color(x, y)}"/>`
    }
  }
  return out
}

/** A dark pointed fir tree standing at (x, base). */
function conifer(
  rand: Rng,
  x: number,
  base: number,
  h: number,
  w: number,
): string {
  const tiers = 8
  const right: Array<Pt> = [[x, base - h]]
  const left: Array<Pt> = []
  for (let i = 1; i <= tiers; i++) {
    const y = base - h + (h * i) / tiers
    const half = (w / 2) * Math.pow(i / tiers, 0.85) * between(rand, 0.75, 1.15)
    right.push([x + half, y], [x + half * 0.45, y - (h / tiers) * 0.2])
    left.unshift(
      [x - half * between(rand, 0.8, 1.1), y],
      [x - half * 0.45, y - (h / tiers) * 0.2],
    )
  }
  const pts = [
    ...right,
    [x + w * 0.05, base + 4] as Pt,
    [x - w * 0.05, base + 4] as Pt,
    ...left,
  ]
  return `M${pts.map(([a, b]) => `${n(a)} ${n(b)}`).join('L')}Z`
}

/** A jagged line through key points, with extra small kinks between. */
function jagged(
  rand: Rng,
  keys: ReadonlyArray<Pt>,
  depth: number,
  amp: number,
): Array<Pt> {
  let pts = [...keys]
  let a = amp
  for (let d = 0; d < depth; d++) {
    const next: Array<Pt> = []
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i]
      const [x1, y1] = pts[i + 1]
      next.push(
        [x0, y0],
        [
          (x0 + x1) / 2 + wobble(rand) * a * 0.3,
          (y0 + y1) / 2 + wobble(rand) * a,
        ],
      )
    }
    next.push(pts[pts.length - 1])
    pts = next
    a /= 2
  }
  return pts
}

const poly = (pts: ReadonlyArray<Pt>) =>
  `M${pts.map(([a, b]) => `${n(a)} ${n(b)}`).join('L')}Z`

export function mountainCat() {
  const W = 736
  const H = 1308
  const rand = rng(41)
  const haze = noise2(3, 90)

  let defs =
    paintDefs(9, 4) +
    blur('b1', 1) +
    blur('b2', 2) +
    blur('b4', 4) +
    blur('b8', 8) +
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#3d4459"/><stop offset=".45" stop-color="#8b7f84"/>` +
    `<stop offset=".7" stop-color="#e6bf98"/><stop offset=".85" stop-color="#f7dcb0"/>` +
    `<stop offset="1" stop-color="#f3d2a6"/></linearGradient>` +
    `<linearGradient id="cloud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4054"/>` +
    `<stop offset=".6" stop-color="#5f5f6e"/><stop offset="1" stop-color="#b59484"/></linearGradient>` +
    `<linearGradient id="rock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a8ea6"/>` +
    `<stop offset="1" stop-color="#5c6a78"/></linearGradient>` +
    `<linearGradient id="snow" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff1dc"/>` +
    `<stop offset=".5" stop-color="#f6e6d6"/><stop offset="1" stop-color="#e9dcd6"/></linearGradient>` +
    `<linearGradient id="far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f9f8e"/>` +
    `<stop offset="1" stop-color="#58705e"/></linearGradient>` +
    `<linearGradient id="slope" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a9a76a"/>` +
    `<stop offset=".35" stop-color="#6f8550"/><stop offset="1" stop-color="#3f5a3e"/></linearGradient>` +
    `<linearGradient id="near" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b6458"/>` +
    `<stop offset="1" stop-color="#26372d"/></linearGradient>` +
    `<linearGradient id="meadow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b0ab66"/>` +
    `<stop offset=".22" stop-color="#849448"/><stop offset=".65" stop-color="#53703a"/>` +
    `<stop offset="1" stop-color="#2f4625"/></linearGradient>` +
    `<linearGradient id="hazeBand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1d3ac" stop-opacity="0"/>` +
    `<stop offset=".7" stop-color="#f1d3ac" stop-opacity=".45"/><stop offset="1" stop-color="#f1d3ac" stop-opacity=".6"/></linearGradient>` +
    `<radialGradient id="sun" cx=".12" cy=".14" r=".9"><stop offset="0" stop-color="#ffe3b3" stop-opacity=".55"/>` +
    `<stop offset=".45" stop-color="#ffd59a" stop-opacity=".16"/><stop offset="1" stop-color="#ffd59a" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vig" cx=".45" cy=".5" r=".8"><stop offset=".55" stop-color="#14140f" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="#14140f" stop-opacity=".5"/></radialGradient>`

  // Sky and clouds: puffy masses, dark on top, lit gold underneath.
  let clouds = ''
  const cloudMass = (
    cx: number,
    cy: number,
    w: number,
    h: number,
    puffs: number,
    lit: number,
  ) => {
    let g = ''
    for (let k = 0; k < puffs * 2; k++) {
      const x = cx + wobble(rand) * w * 1.2
      const y = cy + wobble(rand) * h * 0.6
      const r = between(rand, h * 0.5, h * 1.1)
      g += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r * between(rand, 1.8, 2.8))}" ry="${n(r * 0.75)}"/>`
    }
    return (
      `<g fill="url(#cloud)">${g}</g>` +
      `<g fill="#f4c48f" opacity="${lit}" transform="translate(0 ${n(h * 0.3)})">${g}</g>`
    )
  }
  const masses: Array<[number, number, number, number, number, number]> = [
    [90, 30, 160, 40, 9, 0],
    [380, 10, 220, 46, 12, 0],
    [650, 40, 150, 40, 8, 0],
    [200, 95, 150, 30, 8, 0.45],
    [520, 110, 170, 30, 9, 0.5],
    [40, 140, 110, 22, 6, 0.6],
    [720, 150, 120, 22, 6, 0.6],
    [360, 150, 90, 16, 5, 0.65],
  ]
  for (const [cx, cy, w, h, p, lit] of masses)
    clouds += cloudMass(cx, cy, w, h, p, lit)
  let streaks = ''
  for (let i = 0; i < 9; i++) {
    const x = between(rand, -60, W)
    const y = between(rand, 168, 218)
    streaks += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(between(rand, 70, 170))}" ry="${n(between(rand, 3, 6))}" fill="${pick(rand, ['#c39f92', '#d6ad94', '#a8918f'])}" opacity=".55"/>`
  }
  const sky =
    `<rect x="-20" y="-20" width="${W + 40}" height="540" fill="url(#sky)"/>` +
    `<g filter="url(#b4)" opacity=".95">${clouds}</g>` +
    `<g filter="url(#b4)">${streaks}</g>`

  // Snowy peaks: each a jagged pyramid, its left face lit, its right in blue shadow.
  const peak = (
    ax: number,
    ay: number,
    hl: number,
    hr: number,
    base: number,
    haze2: number,
  ) => {
    const left = jagged(
      rand,
      [
        [ax, ay],
        [ax - hl * 0.4, ay + (base - ay) * 0.35],
        [ax - hl, base],
      ],
      3,
      22,
    )
    const right = jagged(
      rand,
      [
        [ax, ay],
        [ax + hr * 0.45, ay + (base - ay) * 0.4],
        [ax + hr, base],
      ],
      3,
      22,
    )
    const spine = jagged(
      rand,
      [
        [ax, ay],
        [ax + hr * 0.04, ay + (base - ay) * 0.5],
        [ax - hl * 0.05, base],
      ],
      3,
      14,
    )
    const lit: Array<Pt> = [...left, ...[...spine].reverse()]
    const dark: Array<Pt> = [...spine, ...[...right].reverse()]
    let rock = ''
    for (let i = 0; i < 9; i++) {
      const t = between(rand, 0.35, 0.95)
      const x = ax + between(rand, -hl, hr) * t
      const y = ay + (base - ay) * t
      const len = between(rand, 14, 46)
      rock += `<path d="M${n(x)} ${n(y)}l${n(between(rand, -10, 10))} ${n(len)}" stroke="${pick(rand, ['#5d6684', '#6c7290', '#525b78'])}" stroke-width="${n(between(rand, 2, 5))}" stroke-linecap="round" opacity=".25"/>`
    }
    return (
      `<g>` +
      `<path d="${poly(lit)}" fill="url(#snow)"/>` +
      `<path d="${poly(dark)}" fill="url(#shadowSnow)"/>` +
      `<path d="${curve(spine)}" stroke="#ffffff" stroke-width="2" fill="none" opacity=".35"/>` +
      `<g filter="url(#b1)">${rock}</g>` +
      `<path d="${poly([...left, ...[...right].reverse()])}" fill="#d9c4b3" opacity="${haze2}"/>` +
      `</g>`
    )
  }
  defs +=
    `<linearGradient id="shadowSnow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8892b5"/>` +
    `<stop offset="1" stop-color="#5d698c"/></linearGradient>`
  const backPeaks: Array<[number, number, number, number]> = [
    [40, 250, 140, 120],
    [255, 236, 150, 110],
    [470, 252, 110, 150],
    [690, 232, 130, 150],
  ]
  const frontPeaks: Array<[number, number, number, number]> = [
    [118, 200, 150, 120],
    [215, 266, 60, 70],
    [345, 236, 120, 80],
    [548, 214, 150, 120],
    [640, 264, 60, 80],
    [742, 244, 90, 70],
    [-24, 268, 60, 80],
  ]
  const massifTop = jagged(
    rand,
    [
      [-20, 330],
      [100, 300],
      [220, 322],
      [330, 296],
      [450, 318],
      [580, 292],
      [700, 314],
      [756, 300],
    ],
    3,
    16,
  )
  const massif = `<path d="${poly([...massifTop, [756, 480], [-20, 480]])}" fill="url(#shadowSnow)"/>`
  const peaks =
    massif +
    backPeaks.map(([x, y, l, r]) => peak(x, y, l, r, 460, 0.35)).join('') +
    frontPeaks.map(([x, y, l, r]) => peak(x, y, l, r, 480, 0)).join('') +
    `<rect y="300" width="${W}" height="200" fill="url(#hazeBand)"/>`

  // Ridges in front of the peaks, far to near.
  const farTop = jagged(
    rand,
    [
      [-20, 420],
      [120, 402],
      [260, 432],
      [400, 410],
      [560, 428],
      [756, 405],
    ],
    3,
    10,
  )
  const slopeTop = jagged(
    rand,
    [
      [-20, 372],
      [60, 380],
      [140, 398],
      [260, 452],
      [380, 506],
      [500, 560],
      [620, 612],
      [756, 650],
    ],
    3,
    10,
  )
  const nearTop = jagged(
    rand,
    [
      [-20, 700],
      [120, 690],
      [250, 720],
      [360, 732],
      [470, 680],
      [600, 628],
      [756, 612],
    ],
    3,
    8,
  )
  const lowTop = jagged(
    rand,
    [
      [-20, 800],
      [150, 790],
      [330, 812],
      [500, 800],
      [756, 790],
    ],
    3,
    6,
  )

  let slopeMarks = ''
  for (let i = 0; i < 45; i++) {
    const x = between(rand, 0, 700)
    const y = between(rand, 420, 760)
    const len = between(rand, 30, 90)
    slopeMarks += `<path d="M${n(x)} ${n(y)}q${n(len * 0.4)} ${n(len * 0.1)} ${n(len * 0.8)} ${n(len * 0.45)}" stroke="${pick(rand, ['#5a7044', '#88935c', '#4b623d', '#9da467'])}" stroke-width="${n(between(rand, 2, 6))}" stroke-linecap="round" opacity=".55"/>`
  }
  let slopeSnow = ''
  for (let i = 0; i < 14; i++) {
    const x = between(rand, -10, 220)
    const y = 380 + (x / 220) * 60 + between(rand, 4, 40)
    slopeSnow += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(between(rand, 10, 34))}" ry="${n(between(rand, 3, 8))}" transform="rotate(${n(between(rand, 10, 30))} ${n(x)} ${n(y)})" fill="${pick(rand, ['#f4ead9', '#e8dfd5', '#fff3df'])}" opacity=".9"/>`
  }
  let slopeTrees = ''
  for (let i = 0; i < 160; i++) {
    const x = between(rand, 0, W)
    const y = between(rand, 470, 760)
    if (!inside([...slopeTop, [756, 800], [-20, 800]], x, y)) continue
    const h = between(rand, 6, 14)
    slopeTrees += `<path d="M${n(x)} ${n(y - h)}l${n(h * 0.3)} ${n(h)}h${n(-h * 0.6)}Z" fill="${pick(rand, ['#2f4733', '#3a5238', '#28402e'])}"/>`
  }

  let nearTrees = ''
  for (let i = 0; i < 110; i++) {
    const x = between(rand, 0, W)
    const y = between(rand, 640, 820)
    if (!inside([...nearTop, [756, 860], [-20, 860]], x, y)) continue
    const h = between(rand, 10, 24)
    nearTrees += `<path d="M${n(x)} ${n(y - h)}l${n(h * 0.28)} ${n(h)}h${n(-h * 0.56)}Z" fill="${pick(rand, ['#1d2d25', '#24362b', '#2b3f31'])}"/>`
  }

  const ridges =
    `<path d="${poly([...farTop, [756, 760], [-20, 760]])}" fill="url(#far)" filter="url(#b2)"/>` +
    `<rect y="380" width="${W}" height="200" fill="url(#hazeBand)" opacity=".7"/>` +
    `<g filter="url(#paintSoft)"><path d="${poly([...slopeTop, [756, 820], [-20, 820]])}" fill="url(#slope)"/>` +
    `<g filter="url(#b8)"><ellipse cx="560" cy="700" rx="260" ry="90" fill="#2d4535" opacity=".45"/><ellipse cx="80" cy="470" rx="160" ry="60" fill="#d8c483" opacity=".35"/></g>` +
    `<g filter="url(#b4)">${slopeMarks}</g><g filter="url(#b1)">${slopeSnow}</g>${slopeTrees}</g>` +
    `<rect y="560" width="${W}" height="180" fill="url(#hazeBand)" opacity=".55"/>` +
    `<path d="${poly([...nearTop, [756, 860], [-20, 860]])}" fill="url(#near)"/>` +
    nearTrees +
    `<path d="${poly([...lowTop, [756, 900], [-20, 900]])}" fill="#26372b"/>`

  // Big firs at the meadow's edge, left and right.
  let firs = ''
  const firSpots: Array<[number, number, number]> = [
    [10, 880, 120],
    [42, 872, 96],
    [78, 884, 70],
    [-14, 890, 80],
    [480, 868, 74],
    [520, 862, 96],
    [560, 870, 120],
    [598, 880, 80],
    [632, 866, 104],
    [668, 874, 70],
    [702, 862, 112],
    [736, 870, 90],
    [440, 876, 46],
  ]
  for (const [x, base, h] of firSpots) {
    firs += `<path d="${conifer(rand, x, base, h, h * 0.42)}" fill="${pick(rand, ['#1b2a20', '#203126', '#17241b'])}"/>`
    // Warm light on the left edge of each tree.
    firs += `<path d="${conifer(rand, x - 2, base, h * 0.96, h * 0.2)}" fill="#7d7a4a" opacity=".25"/>`
  }

  // The meadow.
  const meadowTop = jagged(
    rand,
    [
      [-20, 858],
      [160, 846],
      [330, 860],
      [520, 852],
      [756, 848],
    ],
    3,
    6,
  )
  const meadowPoly: Array<Pt> = [...meadowTop, [756, H + 20], [-20, H + 20]]
  let meadowBack = ''
  let meadowGrass = ''
  for (let i = 0; i < 2600; i++) {
    const y = between(rand, 850, H + 30)
    const x = between(rand, -10, W + 10)
    const depth = (y - 850) / (H - 850)
    const l = 6 + depth * 46 * between(rand, 0.6, 1.3)
    const lit = haze(x * 2, y) > 0.6 - (1 - depth) * 0.2
    const c = lit
      ? pick(rand, ['#c4bd72', '#b2b465', '#d6cb86', '#9dac5b'])
      : pick(rand, ['#6f8a45', '#5a7438', '#85994e', '#4d6431'])
    const p = `<path d="${blade(x, y, l, wobble(rand) * 30, wobble(rand) * l * 0.3, 1 + depth * 2.6)}" fill="${c}"/>`
    if (depth < 0.3) meadowBack += p
    else meadowGrass += p
  }
  let wildflowers = ''
  for (let i = 0; i < 170; i++) {
    const y = between(rand, 880, H)
    const x = between(rand, 0, W)
    const depth = (y - 850) / (H - 850)
    const r = 1.4 + depth * 4.5
    const c = pick(rand, [
      '#9b7ccf',
      '#b49ae0',
      '#8466be',
      '#c9b6ea',
      '#f2ecf6',
    ])
    // Little stalk, then a cluster of tiny petals.
    wildflowers += `<path d="M${n(x)} ${n(y + r * 4)}q${n(wobble(rand) * 3)} ${n(-r * 2)} 0 ${n(-r * 4)}" stroke="#5d7a3a" stroke-width="${n(0.6 + depth)}" fill="none"/>`
    for (let k = 0; k < 4; k++) {
      wildflowers += `<circle cx="${n(x + wobble(rand) * r)}" cy="${n(y + wobble(rand) * r * 0.8)}" r="${n(r * between(rand, 0.5, 0.8))}" fill="${c}"/>`
    }
  }
  let meadowShade = ''
  for (let i = 0; i < 14; i++) {
    meadowShade += `<ellipse cx="${n(between(rand, 0, W))}" cy="${n(between(rand, 960, H))}" rx="${n(between(rand, 80, 200))}" ry="${n(between(rand, 20, 50))}" fill="#24381c" opacity=".35"/>`
  }
  const meadow =
    `<path d="${poly(meadowPoly)}" fill="url(#meadow)"/>` +
    `<g filter="url(#b8)">${meadowShade}<ellipse cx="380" cy="905" rx="420" ry="28" fill="#e8d28a" opacity=".3"/></g>` +
    `<g filter="url(#b1)">${meadowBack}</g>` +
    meadowGrass +
    wildflowers

  // The cat, seen from behind, head turned a little right.
  const headC: Pt = [264, 790]
  const headPts: Array<Pt> = [
    [208, 792],
    [214, 762],
    [238, 742],
    [270, 737],
    [300, 746],
    [319, 768],
    [324, 796],
    [314, 822],
    [290, 838],
    [256, 841],
    [226, 830],
  ]
  const earL: Array<Pt> = [
    [216, 774],
    [220, 708],
    [262, 748],
  ]
  const earR: Array<Pt> = [
    [280, 744],
    [312, 703],
    [320, 774],
  ]
  const bodyPts: Array<Pt> = [
    [232, 818],
    [198, 846],
    [176, 892],
    [162, 950],
    [148, 1008],
    [126, 1058],
    [106, 1110],
    [102, 1160],
    [126, 1196],
    [200, 1210],
    [278, 1204],
    [320, 1182],
    [334, 1130],
    [326, 1070],
    [310, 1010],
    [302, 950],
    [298, 892],
    [298, 846],
    [290, 820],
  ]
  const body = sampled(bodyPts)
  const head = sampled(headPts)
  const tailPts: Array<Pt> = [
    [282, 1188],
    [330, 1200],
    [372, 1198],
    [400, 1182],
    [406, 1162],
    [394, 1150],
  ]
  const tailPoly: Array<Pt> = []
  const side = (i: number, sign: number) => {
    const p = tailPts[i]
    const q = tailPts[Math.min(i + 1, tailPts.length - 1)]
    const o = tailPts[Math.max(i - 1, 0)]
    const dx = q[0] - o[0]
    const dy = q[1] - o[1]
    const d = Math.hypot(dx, dy) || 1
    const w = 15 * (1 - i / (tailPts.length + 1))
    tailPoly.push([p[0] - sign * (dy / d) * w, p[1] + sign * (dx / d) * w])
  }
  for (let i = 0; i < tailPts.length; i++) side(i, 1)
  for (let i = tailPts.length - 1; i >= 0; i--) side(i, -1)
  const tail = sampled(tailPoly, 4)

  // Tabby: curved dark bands from the spine down the sides, like a mackerel.
  const spineX = (y: number) => 264 - ((y - 820) / 380) * 50
  const bandAt = (x: number, y: number) => {
    const dx = x - spineX(y)
    const y0 = y - 46 * (dx / 120) ** 2
    const phase = (y0 - 846) / 34
    return phase - Math.floor(phase)
  }
  const tabby = (x: number, y: number) => {
    const dx = x - spineX(y)
    const lit = dx / 110
    if (Math.abs(dx) < 10 || bandAt(x, y) < 0.3)
      return lit < -0.6
        ? pick(rand, ['#6a543d', '#7a6247'])
        : pick(rand, ['#3a2d22', '#43342717'.slice(0, 7), '#2f251c'])
    if (lit < -0.55) return pick(rand, ['#c4a277', '#b8976d', '#cfae80'])
    if (lit > 0.45) return pick(rand, ['#4f4133', '#5a4a3a', '#46392c'])
    return pick(rand, ['#7a6650', '#836d55', '#6f5c47', '#8a7459'])
  }
  let stripes = `<path d="${curve([
    [264, 820],
    [258, 900],
    [248, 1000],
    [232, 1100],
    [218, 1190],
  ])}" stroke="#2a2119" stroke-width="18" fill="none" stroke-linecap="round"/>`
  for (let y0 = 846; y0 < 1200; y0 += 34) {
    const sx = spineX(y0)
    const lw = between(rand, 7, 15)
    const l: Pt = [sx - 130, y0 + 54 + wobble(rand) * 8]
    const r: Pt = [sx + 130, y0 + 54 + wobble(rand) * 8]
    stripes += `<path d="M${n(l[0])} ${n(l[1])}Q${n(sx - 56)} ${n(y0 - 4)} ${n(sx)} ${n(y0)}Q${n(sx + 56)} ${n(y0 - 4)} ${n(r[0])} ${n(r[1])}" stroke="#2a2119" stroke-width="${n(lw)}" fill="none" stroke-linecap="round" stroke-dasharray="${n(between(rand, 25, 70))} ${n(between(rand, 8, 22))} ${n(between(rand, 15, 50))} ${n(between(rand, 6, 14))}"/>`
  }
  defs +=
    `<linearGradient id="catBase" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b49572"/>` +
    `<stop offset=".3" stop-color="#7a6550"/><stop offset=".75" stop-color="#55463a"/>` +
    `<stop offset="1" stop-color="#3a2f25"/></linearGradient>` +
    `<clipPath id="catClip"><path d="${blob(bodyPts)}"/></clipPath>` +
    `<clipPath id="headClip"><path d="${blob(headPts)}"/></clipPath>`
  const furDown = (x: number) => 180 - (x - 215) * 0.35
  const catBody =
    `<path d="${blob(bodyPts)}" fill="url(#catBase)"/>` +
    `<g clip-path="url(#catClip)">` +
    `<g filter="url(#b8)">` +
    `<ellipse cx="150" cy="1092" rx="42" ry="80" fill="#d9b88a" opacity=".55"/>` +
    `<ellipse cx="190" cy="890" rx="30" ry="50" fill="#d0ae80" opacity=".45"/>` +
    `<ellipse cx="312" cy="1060" rx="34" ry="130" fill="#241c15" opacity=".55"/>` +
    `<ellipse cx="220" cy="1196" rx="120" ry="20" fill="#241c15" opacity=".5"/>` +
    `</g>` +
    `<g filter="url(#b2)" opacity=".62">${stripes}</g>` +
    `<g opacity=".8">${fur({ rand, poly: body, count: 3600, color: tabby, angle: furDown, len: [5, 10], width: [1.2, 2.2] })}</g>` +
    `</g>` +
    fluff(
      rand,
      body,
      2.4,
      (x, y) =>
        x < spineX(y) - 50
          ? pick(rand, ['#c9a87c', '#b8976d', '#d6b78a'])
          : pick(rand, ['#4f4133', '#5d4c3a', '#6b5944']),
      [3, 7],
      [1, 1.8],
      (_x, y) => y > 1180,
    )

  const tailFur =
    `<path d="${blob(tailPoly)}" fill="#55463a"/>` +
    fur({
      rand,
      poly: tail,
      count: 460,
      color: (x) =>
        Math.sin(x / 8) > 0.35
          ? pick(rand, ['#251d16', '#30261d'])
          : pick(rand, ['#8a7459', '#9a8264', '#6c5a45']),
      angle: () => 100,
      len: [6, 11],
      width: [1.6, 2.6],
    }) +
    fluff(
      rand,
      tail,
      3,
      () => pick(rand, ['#6c5946', '#857056', '#4a3c2f']),
      [4, 8],
      [1.2, 2],
    )

  const earFill = (pts: Array<Pt>, lit: boolean) =>
    `<path d="${blob(pts)}" fill="${lit ? '#6b563f' : '#3a2f25'}"/>` +
    fur({
      rand,
      poly: sampled(pts, 6),
      count: 110,
      color: () =>
        lit
          ? pick(rand, ['#8a7052', '#a5875f', '#5d4a37'])
          : pick(rand, ['#2a2119', '#4a3c2e', '#5a4a38']),
      angle: () => 0,
      len: [4, 8],
      width: [1.3, 2],
    }) +
    fluff(
      rand,
      sampled(pts, 6),
      4,
      () => (lit ? '#e2c393' : '#6b5944'),
      [3, 6],
      [1, 1.6],
    )
  const headStripes =
    `<g stroke="#241c15" stroke-linecap="round" fill="none" opacity=".75" filter="url(#b2)">` +
    `<path d="M262 742Q258 790 256 840" stroke-width="9"/>` +
    `<path d="M240 750Q232 790 236 836" stroke-width="7"/>` +
    `<path d="M286 750Q290 792 282 836" stroke-width="7"/>` +
    `<path d="M220 790Q240 800 252 820" stroke-width="5"/></g>`
  const headFur =
    earFill(earL, true) +
    earFill(earR, false) +
    `<path d="M304 716q9 26 10 54" stroke="#d9b99c" stroke-width="3" fill="none" opacity=".65" stroke-linecap="round"/>` +
    `<path d="${blob(headPts)}" fill="url(#catBase)"/>` +
    `<g clip-path="url(#headClip)">` +
    `<g filter="url(#b8)"><ellipse cx="224" cy="782" rx="16" ry="30" fill="#d2b083" opacity=".4"/>` +
    `<ellipse cx="316" cy="806" rx="18" ry="26" fill="#c3a37f" opacity=".6"/></g>` +
    headStripes +
    `<g opacity=".8">` +
    fur({
      rand,
      poly: head,
      count: 1000,
      color: (x) => {
        if (x < 226) return pick(rand, ['#c4a277', '#b08f68', '#cfae80'])
        if (x > 304) return pick(rand, ['#b39776', '#c3a682', '#9a8064'])
        return pick(rand, ['#6c5a45', '#7a6650', '#5d4c3a', '#4a3c2e'])
      },
      angle: (x) => 180 + (x - headC[0]) * 0.9,
      len: [5, 10],
      width: [1.4, 2.4],
    }) +
    `</g></g>` +
    fluff(
      rand,
      head,
      3,
      (x) =>
        x < 240
          ? pick(rand, ['#e8cb9c', '#d6b585'])
          : x > 300
            ? pick(rand, ['#c9ad88', '#b39776'])
            : pick(rand, ['#7a6650', '#5d4c3a']),
      [4, 8],
      [1.1, 1.9],
    ) +
    `<g stroke="#f6ead4" stroke-width="1.1" stroke-linecap="round" fill="none" opacity=".85">` +
    `<path d="M316 806q28 -6 54 -14"/><path d="M318 812q28 0 56 -2"/><path d="M316 818q26 6 50 12"/></g>`

  const cat =
    `<ellipse cx="220" cy="1202" rx="160" ry="20" fill="#1d2414" opacity=".55" filter="url(#b8)"/>` +
    `<g filter="url(#paint)">${tailFur}${catBody}${headFur}</g>`

  // Grass in front of the cat's feet.
  let front = ''
  for (let i = 0; i < 260; i++) {
    const x = between(rand, 60, 440)
    const y = between(rand, 1180, 1240)
    const l = between(rand, 18, 48)
    front += `<path d="${blade(x, y, l, wobble(rand) * 28, wobble(rand) * l * 0.3, between(rand, 1.6, 3.2))}" fill="${pick(rand, ['#7a9348', '#93a85a', '#62803c', '#b4b66c'])}"/>`
  }
  for (let i = 0; i < 160; i++) {
    const x = between(rand, -10, W + 10)
    const y = between(rand, H - 70, H + 30)
    const l = between(rand, 50, 110)
    front += `<path d="${blade(x, y, l, wobble(rand) * 24, wobble(rand) * l * 0.3, between(rand, 3, 5.5))}" fill="${pick(rand, ['#4f6a30', '#5f7c38', '#3f5728', '#7d9448'])}"/>`
  }

  const body2 =
    `<g filter="url(#paint)">${sky}${peaks}${ridges}${firs}${meadow}</g>` +
    cat +
    `<g filter="url(#paint)">${front}</g>` +
    `<g filter="url(#paint)" opacity=".9">${tailFur}</g>` +
    `<rect width="${W}" height="${H}" fill="url(#sun)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `<rect width="${W}" height="${H}" fill="#ffd7a8" opacity=".06"/>` +
    paintOver(W, H, 0.3, 0.06)

  return svg(W, H, defs, body2)
}

/** A plaid pattern of light and dark bands, `size` apart, for a scarf. */
function plaid(
  rand: Rng,
  box: [number, number, number, number],
  size: number,
): string {
  const [x0, y0, x1, y1] = box
  let out = ''
  for (let x = x0; x < x1; x += size) {
    out += `<rect x="${n(x)}" y="${y0}" width="${n(size * 0.42)}" height="${y1 - y0}" fill="#f4e6e2" opacity=".32"/>`
    out += `<rect x="${n(x + size * 0.62)}" y="${y0}" width="${n(size * 0.06)}" height="${y1 - y0}" fill="#7c2420" opacity=".5"/>`
  }
  for (let y = y0; y < y1; y += size) {
    out += `<rect x="${x0}" y="${n(y)}" width="${x1 - x0}" height="${n(size * 0.42)}" fill="#f4e6e2" opacity=".32"/>`
    out += `<rect x="${x0}" y="${n(y + size * 0.62)}" width="${x1 - x0}" height="${n(size * 0.06)}" fill="#7c2420" opacity=".5"/>`
  }
  // Woven texture: tiny diagonal threads.
  for (let i = 0; i < 2600; i++) {
    const x = between(rand, x0, x1)
    const y = between(rand, y0, y1)
    out += `<path d="M${n(x)} ${n(y)}l3 3" stroke="${pick(rand, ['#e9cfc8', '#8f2d26', '#c45a4c'])}" stroke-width="1.2" opacity=".45"/>`
  }
  return out
}

export function snowCat() {
  const W = 736
  const H = 977
  const rand = rng(51)
  const lumpy = noise2(7, 60)

  let defs =
    paintDefs(13, 4) +
    blur('b1', 1) +
    blur('b2', 2) +
    blur('b3', 3) +
    blur('b6', 6) +
    blur('b12', 12) +
    `<linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6f84b2"/>` +
    `<stop offset=".6" stop-color="#9eabcd"/><stop offset="1" stop-color="#c3c4dc"/></linearGradient>` +
    `<radialGradient id="sunset" cx=".98" cy=".24" r=".55"><stop offset="0" stop-color="#f7b394" stop-opacity=".95"/>` +
    `<stop offset=".45" stop-color="#ecaeac" stop-opacity=".55"/><stop offset="1" stop-color="#d9b2c2" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfd5ea"/>` +
    `<stop offset=".5" stop-color="#e3e6f4"/><stop offset="1" stop-color="#f1f2fa"/></linearGradient>` +
    `<linearGradient id="bank" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eef0fa"/>` +
    `<stop offset=".5" stop-color="#d6dcf0"/><stop offset="1" stop-color="#b9c3e2"/></linearGradient>` +
    `<radialGradient id="lamp"><stop offset="0" stop-color="#fff1c4"/><stop offset=".25" stop-color="#ffc56a" stop-opacity=".9"/>` +
    `<stop offset="1" stop-color="#ffb45a" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="face" cx=".42" cy=".48" r=".62"><stop offset="0" stop-color="#fbe9d4"/>` +
    `<stop offset=".55" stop-color="#f2d2b0"/><stop offset=".85" stop-color="#e5b68e"/><stop offset="1" stop-color="#d8a57f"/></radialGradient>` +
    `<radialGradient id="eyeBall" cx=".45" cy=".42" r=".6"><stop offset="0" stop-color="#3b4a2c"/>` +
    `<stop offset=".55" stop-color="#26301d"/><stop offset="1" stop-color="#151a12"/></radialGradient>` +
    `<radialGradient id="vig" cx=".55" cy=".55" r=".8"><stop offset=".6" stop-color="#1a2040" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="#1a2040" stop-opacity=".35"/></radialGradient>`

  const VP: Pt = [390, 246]

  // Sky, the pink glow low on the right, and far mountains.
  const sky =
    `<rect x="-20" y="-20" width="${W + 40}" height="340" fill="url(#dusk)"/>` +
    `<rect x="-20" y="-20" width="${W + 40}" height="340" fill="url(#sunset)"/>` +
    `<path d="${poly(
      jagged(
        rand,
        [
          [430, 236],
          [520, 222],
          [600, 200],
          [650, 190],
          [700, 196],
          [756, 186],
          [756, 260],
          [430, 260],
        ],
        2,
        4,
      ),
    )}" fill="#8796c0" filter="url(#b2)"/>` +
    `<path d="${poly([
      [600, 202],
      [650, 190],
      [700, 197],
      [756, 187],
      [756, 200],
      [700, 206],
      [650, 200],
    ])}" fill="#d7dcef" opacity=".7" filter="url(#b1)"/>` +
    `<path d="${poly(
      jagged(
        rand,
        [
          [420, 246],
          [520, 238],
          [620, 236],
          [756, 228],
          [756, 264],
          [420, 264],
        ],
        2,
        3,
      ),
    )}" fill="#6f7ea8" filter="url(#b2)"/>`

  // Trees and houses on the left, a little out of focus.
  let trees = ''
  let treeSnow = ''
  for (let i = 0; i < 16; i++) {
    const x = between(rand, 80, 360)
    const h = between(rand, 120, 210)
    trees += `<path d="${conifer(rand, x, 250, h, h * 0.36)}" fill="${pick(rand, ['#26323e', '#2c3a46', '#212b36'])}"/>`
    for (let k = 0; k < 5; k++) {
      const t = between(rand, 0.2, 0.9)
      const half = h * 0.18 * t
      treeSnow += `<ellipse cx="${n(x + between(rand, -half, half) * 0.8)}" cy="${n(250 - h + h * t)}" rx="${n(between(rand, 3, 3 + half * 0.4))}" ry="${n(between(rand, 1.2, 2.5))}" fill="#b9c3df" opacity=".7"/>`
    }
  }
  const house = (x: number, y: number, w: number, h: number, roof: number) => {
    let boards = ''
    for (let by = y + 8; by < y + h; by += 9) {
      boards += `<path d="M${x} ${by}h${w}" stroke="#b8c0d9" stroke-width="1.2" opacity=".7"/>`
    }
    const win = (
      wx: number,
      wy: number,
      ww: number,
      wh: number,
      lit: boolean,
    ) =>
      `<rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" fill="${lit ? '#f1c98f' : '#4a5571'}" stroke="#f3f5fb" stroke-width="3"/>`
    return (
      `<path d="${poly([
        [x - 6, y],
        [x + w / 2, y - roof],
        [x + w + 6, y],
      ])}" fill="#eef1f9"/>` +
      `<path d="${poly([
        [x - 6, y],
        [x + w / 2, y - roof],
        [x + w + 6, y],
        [x + w + 2, y + 6],
        [x + w / 2, y - roof + 8],
        [x - 2, y + 6],
      ])}" fill="#9aa5c4"/>` +
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#e2e6f2"/>` +
      boards +
      win(x + w * 0.18, y + h * 0.22, w * 0.22, h * 0.26, false) +
      win(x + w * 0.58, y + h * 0.22, w * 0.22, h * 0.26, true) +
      `<rect x="${x + w - 8}" y="${y}" width="8" height="${h}" fill="#c4cbe1"/>`
    )
  }
  const town =
    `<g filter="url(#b2)">` +
    `<g filter="url(#paintSoft)">${trees}</g>${treeSnow}` +
    house(-20, 70, 112, 160, 80) +
    house(100, 160, 110, 84, 46) +
    // Snowy cars parked on the left.
    `<path d="M-10 262q10 -40 60 -44q60 -2 90 18q20 4 24 30z" fill="#e7ebf6"/>` +
    `<path d="M10 250h120" stroke="#56607e" stroke-width="7" opacity=".6"/>` +
    `<path d="M200 252q8 -22 44 -24q40 0 60 18v8z" fill="#e3e7f3"/>` +
    // The utility pole and its wires.
    `<path d="M404 0h7l-2 250h-4z" fill="#3b4256"/>` +
    `<path d="M398 30h20" stroke="#3b4256" stroke-width="4"/>` +
    `<g stroke="#4c536a" stroke-width="1.6" fill="none" opacity=".8">` +
    `<path d="M410 30Q470 10 520 -6"/><path d="M412 34Q480 18 540 -4"/><path d="M406 30Q300 8 240 -8"/></g>` +
    `</g>`

  const lampSpots: Array<[number, number, number]> = [
    [313, 150, 30],
    [400, 134, 26],
    [378, 214, 18],
    [394, 226, 14],
    [360, 230, 12],
    [420, 230, 10],
  ]
  const lamps =
    lampSpots
      .map(
        ([x, y, r]) =>
          `<circle cx="${x}" cy="${y}" r="${r * 1.6}" fill="url(#lamp)" opacity=".85"/><circle cx="${x}" cy="${y}" r="${n(r * 0.18)}" fill="#fff6dc"/>`,
      )
      .join('') +
    // Their warm light on the snow below.
    `<ellipse cx="360" cy="262" rx="90" ry="12" fill="#ffd9a6" opacity=".35" filter="url(#b6)"/>`

  // The snowy road, the snowbank and the car on the right.
  const roadPoly: Array<Pt> = [
    [-20, 250],
    [VP[0] - 20, VP[1]],
    [VP[0] + 30, VP[1]],
    [420, 300],
    [300, 560],
    [150, 1000],
    [-20, 1000],
  ]
  let tracks = ''
  for (const [ex, w] of [
    [-40, 10],
    [60, 8],
    [150, 9],
    [220, 7],
  ] as Array<[number, number]>) {
    tracks += `<path d="M${n(VP[0] - 6)} ${VP[1] + 4}L${ex} 977" stroke="#b5bfdc" stroke-width="${w}" opacity=".45"/>`
  }
  let lumps = ''
  for (let i = 0; i < 70; i++) {
    const x = between(rand, 140, W + 20)
    const y = between(rand, 250, H)
    // Only on the bank: right of a line from the far end of the road down to the left.
    const edge = VP[0] + 30 - ((y - VP[1]) / (H - VP[1])) * 330
    if (x < edge - 30) continue
    const depth = (y - 250) / (H - 250)
    const rx = between(rand, 30, 80) * (0.4 + depth)
    const ry = rx * between(rand, 0.3, 0.5)
    lumps += `<ellipse cx="${n(x)}" cy="${n(y + ry * 0.6)}" rx="${n(rx)}" ry="${n(ry)}" fill="#aeb8da" opacity=".5"/>`
    lumps += `<ellipse cx="${n(x - rx * 0.15)}" cy="${n(y)}" rx="${n(rx * 0.9)}" ry="${n(ry * 0.85)}" fill="${lumpy(x, y) > 0.5 ? '#f6f6fc' : '#e6e9f6'}"/>`
  }
  const bankPoly: Array<Pt> = [
    [VP[0] + 10, VP[1] - 2],
    [470, 250],
    [560, 270],
    [736, 300],
    [760, 300],
    [760, 1000],
    [140, 1000],
    [250, 700],
    [330, 470],
    [372, 320],
  ]
  let sparkle = ''
  for (let i = 0; i < 220; i++) {
    const y = between(rand, 270, H)
    sparkle += `<circle cx="${n(between(rand, 0, W))}" cy="${n(y)}" r="${n(between(rand, 0.6, 1.2 + (y / H) * 1.4))}" fill="#ffffff" opacity="${n(between(rand, 0.4, 0.9), 2)}"/>`
  }
  let prints = ''
  for (let i = 0; i < 18; i++) {
    const t = i / 18
    const y = 330 + t * t * 640
    const x = 300 - t * 200 + (i % 2 ? 14 : -14) * (0.4 + t)
    prints += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(4 + t * 14)}" ry="${n(2 + t * 7)}" fill="#a9b3d6" opacity=".55"/>`
  }
  const ground =
    `<path d="${poly(roadPoly)}" fill="url(#road)"/>` +
    `<g filter="url(#b2)">${prints}</g>` +
    `<g filter="url(#b3)">${tracks}</g>` +
    // Soft blue shadows on the road.
    `<g filter="url(#b12)"><ellipse cx="90" cy="700" rx="160" ry="60" fill="#b9c2e0" opacity=".6"/>` +
    `<ellipse cx="190" cy="430" rx="120" ry="30" fill="#c2cae4" opacity=".6"/></g>` +
    // The plowed bank by the road, low and lumpy.
    `<path d="${blob([
      [-20, 262],
      [140, 250],
      [300, 252],
      [200, 280],
      [60, 300],
      [-20, 310],
    ])}" fill="#e8ebf6"/>` +
    `<path d="${poly(bankPoly)}" fill="url(#bank)"/>` +
    // The bank's ridge, lit on top.
    `<path d="${curve([
      [VP[0] + 6, VP[1] + 2],
      [372, 320],
      [330, 470],
      [290, 610],
      [250, 760],
      [210, 977],
    ])}" stroke="#ffffff" stroke-width="14" fill="none" opacity=".7" filter="url(#b6)"/>` +
    `<g filter="url(#b6)">${lumps}</g>` +
    sparkle +
    // A snowed-in car on the right.
    `<g filter="url(#b2)"><path d="M520 300q6 -28 40 -40q40 -26 110 -26q60 0 90 16v60z" fill="#3a4560"/>` +
    `<path d="M506 286q10 -40 70 -52q60 -14 120 -10q40 4 64 14v22q-80 -12 -150 -4q-60 8 -104 30z" fill="#eef0f9"/>` +
    `<path d="M500 300q130 -24 260 0v40q-130 -20 -260 4z" fill="#e4e8f5"/>` +
    `<ellipse cx="700" cy="292" rx="20" ry="6" fill="#ffe3b0" opacity=".5"/></g>`

  // The cat: a big round cream face close to us, a red plaid scarf below.
  const headPts: Array<Pt> = [
    [428, 612],
    [440, 560],
    [470, 520],
    [520, 498],
    [580, 494],
    [650, 506],
    [720, 530],
    [760, 570],
    [770, 640],
    [760, 720],
    [720, 770],
    [650, 790],
    [570, 790],
    [500, 768],
    [450, 720],
    [430, 670],
  ]
  const head = sampled(headPts)
  const earL: Array<Pt> = [
    [450, 566],
    [488, 426],
    [560, 506],
  ]
  const earR: Array<Pt> = [
    [668, 510],
    [742, 482],
    [756, 600],
  ]
  const bodyPts: Array<Pt> = [
    [400, 690],
    [560, 760],
    [756, 740],
    [756, 990],
    [330, 990],
    [340, 820],
  ]
  const nose: Pt = [520, 652]
  const eyes: Array<[number, number, number]> = [
    [494, 580, 22],
    [622, 634, 24],
  ]

  const cream = (x: number, y: number) => {
    // Warmer, more ginger toward the top and the edges, paler at the muzzle.
    const d = Math.hypot(x - nose[0], y - nose[1])
    if (d < 60) return pick(rand, ['#fbefe2', '#f7e6d3', '#fff6ec'])
    if (y < 560 || x > 700)
      return pick(rand, ['#e8b98f', '#dfaa80', '#f0c9a2', '#d89d74'])
    return pick(rand, ['#f4dcc0', '#efd0ae', '#f7e3cb', '#e9c49f'])
  }
  const outward = (x: number, y: number) =>
    (Math.atan2(x - nose[0], -(y - nose[1])) * 180) / Math.PI

  const earFill = (pts: Array<Pt>) => {
    const [a, tip, c] = pts
    const inner: Array<Pt> = [
      [a[0] + (c[0] - a[0]) * 0.2, a[1] + (c[1] - a[1]) * 0.2 - 4],
      [
        tip[0] + (a[0] + c[0] - 2 * tip[0]) * 0.18,
        tip[1] + (a[1] + c[1] - 2 * tip[1]) * 0.18,
      ],
      [a[0] + (c[0] - a[0]) * 0.8, a[1] + (c[1] - a[1]) * 0.8 - 4],
    ]
    let tufts = ''
    for (let i = 0; i < 26; i++) {
      const t = between(rand, 0.15, 0.8)
      const x = a[0] + (c[0] - a[0]) * between(rand, 0.25, 0.75)
      const y = a[1] + (c[1] - a[1]) * 0.5 - 6
      const len = between(rand, 16, 36)
      const ang = (Math.atan2(tip[0] - x, -(tip[1] - y)) * 180) / Math.PI
      tufts += `<path d="${blade(x, y, len * t + 10, ang + wobble(rand) * 20, wobble(rand) * 6, 1.4)}" fill="#fff8ee" opacity=".8"/>`
    }
    return (
      `<path d="${blob(pts)}" fill="#e4ad82"/>` +
      `<path d="${blob(inner)}" fill="#f2c4b2"/>` +
      tufts +
      fluff(
        rand,
        sampled(pts, 6),
        3,
        () => pick(rand, ['#e8b98f', '#f0c9a2']),
        [3, 7],
        [1, 1.6],
      )
    )
  }

  const eye = ([x, y, r]: [number, number, number]) =>
    `<circle cx="${x}" cy="${y}" r="${r + 3.5}" fill="#3c2a20" opacity=".65"/>` +
    `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#eyeBall)"/>` +
    `<circle cx="${x}" cy="${y}" r="${n(r * 0.62)}" fill="#0b0c0a"/>` +
    `<ellipse cx="${n(x - r * 0.35)}" cy="${n(y - r * 0.38)}" rx="${n(r * 0.26)}" ry="${n(r * 0.2)}" fill="#f6f8ff" opacity=".9"/>` +
    `<circle cx="${n(x + r * 0.4)}" cy="${n(y + r * 0.35)}" r="${n(r * 0.08)}" fill="#dfe6ff" opacity=".7"/>` +
    // A rim of ginger fur over the eye.
    `<path d="M${n(x - r - 4)} ${n(y - 2)}Q${x} ${n(y - r - 12)} ${n(x + r + 4)} ${n(y - 4)}" stroke="#e0aa80" stroke-width="3" fill="none" opacity=".6"/>`

  let whiskers = ''
  for (const [dx, dy, ex, ey] of [
    [-20, 18, -130, 0],
    [-18, 24, -136, 34],
    [-14, 28, -120, 62],
    [30, 30, 160, 40],
    [32, 36, 150, 76],
    [28, 40, 130, 104],
  ] as Array<[number, number, number, number]>) {
    const x = nose[0] + dx
    const y = nose[1] + dy
    whiskers += `<path d="M${x} ${y}q${n(ex * 0.5)} ${n(ey * 0.3 - 10)} ${ex} ${ey}" stroke="#fffaf2" stroke-width="1.4" fill="none" opacity=".85"/>`
  }

  // Forehead stripes, faint and ginger.
  const forehead =
    `<g stroke="#d99a6b" stroke-linecap="round" fill="none" opacity=".55" filter="url(#b2)">` +
    `<path d="M560 512q-4 26 6 52" stroke-width="7"/><path d="M590 506q2 30 10 56" stroke-width="7"/>` +
    `<path d="M532 522q-8 22 -2 44" stroke-width="5"/><path d="M620 514q8 26 14 50" stroke-width="5"/></g>`

  const face =
    `<path d="${blob(headPts)}" fill="url(#face)"/>` +
    `<clipPath id="headClip2"><path d="${blob(headPts)}"/></clipPath>` +
    `<g clip-path="url(#headClip2)">` +
    // Cool light from the sky on the left, shade on the right.
    `<g filter="url(#b12)"><ellipse cx="700" cy="680" rx="80" ry="130" fill="#c1906e" opacity=".55"/>` +
    `<ellipse cx="470" cy="620" rx="40" ry="80" fill="#e8e6f2" opacity=".5"/>` +
    `<ellipse cx="535" cy="690" rx="70" ry="45" fill="#fff6ee" opacity=".8"/></g>` +
    forehead +
    `<g opacity=".7">${fur({ rand, poly: head, count: 2600, color: cream, angle: outward, len: [6, 13], width: [1.3, 2.4] })}</g>` +
    `</g>` +
    fluff(rand, head, 2.6, (x, y) => cream(x, y), [6, 14], [1.2, 2.2]) +
    eyes.map(eye).join('') +
    // Nose and mouth.
    `<path d="M${nose[0] - 13} ${nose[1] - 6}q13 -5 26 2q-4 12 -14 16q-10 -6 -12 -18z" fill="#e79a8f"/>` +
    `<path d="M${nose[0] - 8} ${nose[1] - 4}q6 -2 10 0" stroke="#f8c9c0" stroke-width="2" fill="none"/>` +
    `<path d="M${nose[0]} ${nose[1] + 12}v10m0 0q-8 10 -18 6m18 -6q10 10 20 4" stroke="#b07a6a" stroke-width="2" fill="none" stroke-linecap="round"/>` +
    whiskers

  // The scarf: a band round the neck and a corner hanging down, with a tassel.
  const scarfPts: Array<Pt> = [
    [345, 696],
    [452, 724],
    [560, 752],
    [662, 764],
    [756, 772],
    [756, 990],
    [560, 990],
    [480, 944],
    [420, 884],
    [372, 824],
    [342, 756],
  ]
  defs += `<clipPath id="scarfClip"><path d="${blob(scarfPts)}"/></clipPath>`
  let tassel = ''
  for (let i = 0; i < 26; i++) {
    const x = 338 + between(rand, -8, 8)
    const len = between(rand, 70, 130)
    tassel += `<path d="M${n(x)} 826q${n(between(rand, -20, 4))} ${n(len * 0.5)} ${n(between(rand, -40, -16))} ${n(len)}" stroke="${pick(rand, ['#b4443a', '#c95a4c', '#9a3530', '#e2b2a8'])}" stroke-width="${n(between(rand, 2, 3.5))}" fill="none" stroke-linecap="round"/>`
  }
  // Fur of the chin and cheeks falling over the scarf's top edge.
  let chin = ''
  for (let i = 0; i < 170; i++) {
    const t = rand()
    const x = 420 + t * 330
    const y = 728 + t * 40 - between(rand, 0, 30) + Math.sin(t * Math.PI) * 18
    const l = between(rand, 8, 20)
    chin += `<path d="${blade(x, y, l, 180 + wobble(rand) * 25, wobble(rand) * 4, between(rand, 1.2, 2.2))}" fill="${cream(x, y)}" opacity=".7"/>`
  }
  const scarf =
    `<path d="${blob(scarfPts)}" fill="#b9473d"/>` +
    `<g clip-path="url(#scarfClip)">` +
    `<g transform="rotate(16 550 850)" filter="url(#b1)">${plaid(rand, [250, 580, 900, 1120], 96)}</g>` +
    // Folds: shade and light.
    `<g filter="url(#b6)"><path d="M380 760Q520 820 700 840" stroke="#6f1f1b" stroke-width="22" fill="none" opacity=".4"/>` +
    `<path d="M420 870Q520 920 640 990" stroke="#6f1f1b" stroke-width="26" fill="none" opacity=".35"/>` +
    `<path d="M370 720Q500 760 740 790" stroke="#fff0ea" stroke-width="12" fill="none" opacity=".3"/></g>` +
    `</g>` +
    `<path d="${blob(scarfPts)}" fill="none" stroke="#8a2c25" stroke-width="2" opacity=".5"/>` +
    `<path d="M338 818q8 -6 14 4" stroke="#8f3029" stroke-width="10" stroke-linecap="round"/>` +
    tassel +
    chin

  const catBody =
    `<path d="${blob(bodyPts)}" fill="#efd2b2"/>` +
    fur({
      rand,
      poly: sampled(bodyPts, 6),
      count: 700,
      color: cream,
      angle: () => 185,
      len: [8, 14],
      width: [1.4, 2.4],
    })

  const cat =
    `<ellipse cx="560" cy="980" rx="260" ry="40" fill="#8f9cc8" opacity=".5" filter="url(#b12)"/>` +
    `<g filter="url(#paint)">${catBody}${earFill(earL)}${earFill(earR)}${face}${scarf}</g>`

  const body =
    `<g filter="url(#paint)">${sky}${town}</g>` +
    lamps +
    `<g filter="url(#paint)">${ground}</g>` +
    cat +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `<rect width="${W}" height="${H}" fill="#ffd7a8" opacity=".03"/>` +
    paintOver(W, H, 0.25, 0.05)

  return svg(W, H, defs, body)
}

export const ALL = {
  'mountain-cat': mountainCat,
  'snow-cat': snowCat,
}
