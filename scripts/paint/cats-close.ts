// Close-up cats: a white paw holding a maple leaf, and a kitten peeking
// down over a ledge.
import {
  between,
  blade,
  blob,
  blur,
  curve,
  mix,
  n,
  noise2,
  paintDefs,
  paintOver,
  pick,
  petal,
  rng,
  shade,
  svg,
  wobble,
} from './lib.ts'
import type { Rng } from './lib.ts'
import { petalGradient, ring } from './flowers.ts'

/** A maple leaf around (0, 0), pointing up, about `size` from tip to stem. */
export function mapleLeaf(size: number): string {
  const lobes: Array<[number, number]> = [
    [-90, 1],
    [-90 - 52, 0.88],
    [-90 + 52, 0.88],
    [-90 - 112, 0.55],
    [-90 + 112, 0.55],
  ]
  const pts: Array<string> = []
  const steps = 120
  for (let i = 0; i < steps; i++) {
    const deg = -90 + (360 / steps) * i
    let r = 0.36
    for (const [a, amp] of lobes) {
      let d = Math.abs(deg - a)
      d = Math.min(d, 360 - d)
      r += amp * 0.78 * Math.exp(-((d / 21) ** 2))
    }
    // Little teeth along the edge.
    r *= 1 + 0.05 * (i % 2 === 0 ? 1 : -1) * Math.min(1, r)
    const rad = (deg * Math.PI) / 180
    pts.push(
      `${n(Math.cos(rad) * r * size * 0.55)} ${n(Math.sin(rad) * r * size * 0.55)}`,
    )
  }
  return `M${pts.join('L')}Z`
}

/** Veins of a maple leaf, as strokes. */
function mapleVeins(size: number): string {
  const s = size * 0.5
  return (
    [-90, -142, -38, -202, 22]
      .map((a) => {
        const r = (a * Math.PI) / 180
        return `M0 0L${n(Math.cos(r) * s)} ${n(Math.sin(r) * s)}`
      })
      .join('') + `M0 0L0 ${n(size * 0.42)}`
  )
}

/** Short fur strokes inside a shape, coloured and turned by functions. */
function fur(
  rand: Rng,
  count: number,
  box: [number, number, number, number],
  inside: (x: number, y: number) => boolean,
  color: (x: number, y: number) => string,
  angle: (x: number, y: number) => number,
  len: [number, number],
  width: [number, number],
  opacity: [number, number] = [0.7, 1],
) {
  const [x0, y0, x1, y1] = box
  let out = ''
  let placed = 0
  for (let i = 0; i < count * 6 && placed < count; i++) {
    const x = between(rand, x0, x1)
    const y = between(rand, y0, y1)
    if (!inside(x, y)) continue
    placed++
    const l = between(rand, len[0], len[1])
    out += `<path d="${blade(x, y, l, angle(x, y) + wobble(rand) * 14, wobble(rand) * l * 0.3, between(rand, width[0], width[1]))}" fill="${color(x, y)}" opacity="${n(between(rand, opacity[0], opacity[1]), 2)}"/>`
  }
  return out
}

export function autumnPaw() {
  const W = 1080
  const H = 1430
  const rand = rng(41)
  const moss = noise2(12, 60)

  // The leg: its middle and half its width at each height.
  const mid = (y: number) => 548 + (y - 760) * 0.035
  const half = (y: number) => {
    const t = Math.max(0, Math.min(1, (y - 770) / (H - 770)))
    return 96 + 156 * t ** 1.35 + Math.max(0, 770 - y) * 0.3
  }
  // The paw: a palm and four toes, seen from below.
  const palm = { x: 548, y: 700, rx: 116, ry: 84 }
  const toes: Array<[number, number, number, number]> = [
    [458, 646, 43, 46],
    [514, 604, 45, 48],
    [584, 604, 45, 48],
    [640, 646, 43, 46],
  ]
  const inEllipse = (
    x: number,
    y: number,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
  ) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1
  const inPaw = (x: number, y: number) =>
    inEllipse(x, y, palm.x, palm.y, palm.rx, palm.ry) ||
    toes.some(([cx, cy, rx, ry]) => inEllipse(x, y, cx, cy, rx, ry))
  const inLeg = (x: number, y: number) =>
    inPaw(x, y) || (y >= 740 && Math.abs(x - mid(y)) < half(y))

  // Outline of the leg, for the base shape.
  const outline: Array<[number, number]> = []
  for (let y = H + 40; y >= 700; y -= 50) outline.push([mid(y) - half(y), y])
  for (let y = 700; y <= H + 40; y += 50) outline.push([mid(y) + half(y), y])
  const pawShapes =
    `<ellipse cx="${palm.x}" cy="${palm.y}" rx="${palm.rx}" ry="${palm.ry}"/>` +
    toes
      .map(
        ([cx, cy, rx, ry]) =>
          `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`,
      )
      .join('')
  const legShape = `<path d="${blob(outline)}"/>` + pawShapes

  // The tabby patch on the back of the leg.
  const patchEdge = noise2(19, 40)
  const inPatch = (x: number, y: number) => {
    const d = ((x - 600) / 80) ** 2 + ((y - 1065) / 205) ** 2
    return d < 0.8 + (patchEdge(x, y) - 0.5) * 0.6
  }
  const furColor = (x: number, y: number) => {
    if (inPatch(x, y)) {
      const band = Math.sin((y + (x - 600) * 0.6) / 20 + patchEdge(x, y) * 3)
      if (band > 0.35) return pick(rand, ['#5a4a3c', '#66553f', '#4e4136'])
      return pick(rand, ['#8f7f6b', '#a08d75', '#7f705e', '#b7a58c'])
    }
    // Shade on the left, sun on the right.
    const t = Math.max(0, Math.min(1, (x - mid(y) + 170) / 330))
    const base = mix('#a49eae', '#fff9ee', t ** 0.9)
    const low = Math.max(0, (y - 1180) / 250)
    return shade(base, wobble(rand) * 0.13 - low * 0.1)
  }
  const furAngle = (x: number, y: number) => {
    if (inPaw(x, y)) return (x - palm.x) * 0.55
    return (x - mid(y)) * 0.12
  }

  let defs =
    paintDefs(9, 4) +
    blur('far', 5.5) +
    blur('mid', 5) +
    blur('near', 2.4) +
    blur('fluff', 1.1) +
    blur('close', 3.5) +
    '<filter id="huge" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="60"/></filter>' +
    `<linearGradient id="ground" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="#14200f"/><stop offset=".45" stop-color="#3a5428"/>` +
    `<stop offset="1" stop-color="#6c8a42"/></linearGradient>` +
    `<linearGradient id="legBase" gradientUnits="userSpaceOnUse" x1="330" y1="0" x2="780" y2="0">` +
    `<stop offset="0" stop-color="#a9a3b2"/><stop offset=".55" stop-color="#ece8ea"/>` +
    `<stop offset="1" stop-color="#fffaf0"/></linearGradient>` +
    `<radialGradient id="pad" cx=".45" cy=".4"><stop offset="0" stop-color="#d9aeac"/>` +
    `<stop offset=".7" stop-color="#b48a8c"/><stop offset="1" stop-color="#94737a"/></radialGradient>` +
    `<radialGradient id="shadeUL" cx="0" cy="0" r="1"><stop offset="0" stop-color="#050a04" stop-opacity=".88"/>` +
    `<stop offset=".5" stop-color="#050a04" stop-opacity=".5"/><stop offset="1" stop-color="#050a04" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="sun" cx=".9" cy=".55" r=".8"><stop offset="0" stop-color="#ffe2a8" stop-opacity=".35"/>` +
    `<stop offset="1" stop-color="#ffe2a8" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vig" cx=".5" cy=".5" r=".78"><stop offset=".55" stop-color="#0d140a" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="#0d140a" stop-opacity=".5"/></radialGradient>`

  // Moss: tiny leaves, darker in the shade.
  let mossy = ''
  for (let i = 0; i < 4200; i++) {
    const x = between(rand, -30, W + 30)
    const y = between(rand, -30, H + 30)
    const lit = Math.min(1, Math.max(0, (x / W + y / H - 0.5) / 1.2))
    const g = moss(x, y)
    const c = mix(
      pick(rand, ['#1f3317', '#2c4520', '#3b5a2a', '#4d6e33']),
      pick(rand, ['#7a9a48', '#93ad55', '#a9bf63']),
      lit * g,
    )
    const len = between(rand, 8, 22)
    mossy += `<path d="${petal(len, len * 0.5)}" transform="translate(${n(x)} ${n(y)}) rotate(${n(rand() * 360)})" fill="${c}"/>`
  }

  // Fallen maple leaves, three depths.
  const leafColors = [
    '#c7341f',
    '#d9572a',
    '#e58a2c',
    '#e9b13c',
    '#b4624f',
    '#a12a22',
    '#d96b5a',
    '#c98a3c',
  ]
  const fallen = (
    count: number,
    size: [number, number],
    box: [number, number, number, number],
  ) => {
    let out = ''
    for (let i = 0; i < count; i++) {
      const x = between(rand, box[0], box[2])
      const y = between(rand, box[1], box[3])
      const s = between(rand, size[0], size[1])
      const lit = Math.min(1, Math.max(0, (x / W + y / H - 0.4) / 1.1))
      const c = shade(
        pick(rand, leafColors),
        -0.55 * (1 - lit) + wobble(rand) * 0.06,
      )
      const tilt = between(rand, 0.55, 1)
      out +=
        `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rand() * 360)}) scale(1 ${n(tilt, 2)})">` +
        `<path d="${mapleLeaf(s)}" fill="${c}"/>` +
        `<path d="${mapleVeins(s)}" stroke="${shade(c, 0.25)}" stroke-width="${n(s / 45)}" fill="none" opacity=".6"/></g>`
    }
    return out
  }

  const background =
    `<rect width="${W}" height="${H}" fill="url(#ground)"/>` +
    `<g filter="url(#far)">${mossy}${fallen(120, [80, 170], [-60, -60, W + 60, H + 60])}</g>` +
    `<g filter="url(#mid)">${fallen(26, [100, 180], [-40, 200, W + 40, H + 40])}</g>` +
    `<rect width="${W}" height="${H}" fill="url(#shadeUL)"/>` +
    `<path d="M-40 -40L${W * 0.95} -40Q${W * 0.55} ${H * 0.25} ${W * 0.32} ${H * 0.55}Q${W * 0.15} ${H * 0.72} -40 ${H * 0.78}Z" fill="#060b05" opacity=".5" filter="url(#huge)"/>`

  // Fur: soft shading under strokes, all kept inside the leg.
  defs += `<clipPath id="legClip">${legShape}</clipPath>`
  const legBox: [number, number, number, number] = [300, 540, 820, H + 20]
  const coarse = fur(
    rand,
    6000,
    legBox,
    inLeg,
    furColor,
    furAngle,
    [16, 34],
    [2.4, 4.6],
    [0.55, 0.95],
  )
  const fine = fur(
    rand,
    3200,
    legBox,
    inLeg,
    furColor,
    furAngle,
    [10, 22],
    [1, 1.8],
    [0.5, 0.9],
  )
  const shading =
    `<g clip-path="url(#legClip)">` +
    `<g filter="url(#mid)">` +
    // Shadow down the left side and under the paw, sun on the right.
    `<path d="M300 760L470 760Q430 1100 420 1500L250 1500Z" fill="#7d7789" opacity=".55"/>` +
    `<ellipse cx="520" cy="820" rx="90" ry="40" fill="#9a94a6" opacity=".3"/>` +
    `<path d="M700 640Q650 1000 720 1500L860 1500L860 600Z" fill="#fff4dc" opacity=".7"/>` +
    // The patch, blended in.
    `<ellipse cx="600" cy="1065" rx="70" ry="190" fill="#8a7a66"/>` +
    `<ellipse cx="610" cy="1010" rx="40" ry="80" fill="#5d4d3e" opacity=".6"/>` +
    `</g></g>`

  // Sunlit fringe: fine hairs sticking out past the edge.
  let fringe = ''
  for (let i = 0; i < 700; i++) {
    let x: number
    let y: number
    let out: number
    const pickPart = rand()
    if (pickPart < 0.5) {
      const [cx, cy, rx, ry] =
        pickPart < 0.12 ? [palm.x, palm.y, palm.rx, palm.ry] : pick(rand, toes)
      const a = between(rand, 170, 370)
      const rr = (a * Math.PI) / 180
      x = cx + Math.cos(rr) * rx * 0.96
      y = cy + Math.sin(rr) * ry * 0.96
      if (inPaw(x + Math.cos(rr) * 6, y + Math.sin(rr) * 6)) continue
      out = a + 90
    } else {
      y = between(rand, 740, H)
      const side = rand() < 0.5 ? -1 : 1
      x = mid(y) + side * half(y) * 0.98
      out = side * between(rand, 35, 85)
    }
    const l = between(rand, 16, 44)
    const sunny = x > 530
    fringe += `<path d="${blade(x, y, l, out + wobble(rand) * 16, wobble(rand) * 8, between(rand, 0.7, 1.5))}" fill="${sunny ? pick(rand, ['#fff6e2', '#ffffff', '#ffe9c4']) : pick(rand, ['#cfcbd6', '#e6e2ea'])}" opacity="${n(between(rand, 0.55, 1), 2)}"/>`
  }

  // Pink-grey pads: one on each toe and the big one, half hidden in fluff.
  const mainPad: Array<[number, number]> = [
    [548, 690],
    [574, 693],
    [596, 706],
    [610, 727],
    [600, 744],
    [578, 742],
    [562, 750],
    [548, 746],
    [534, 750],
    [518, 742],
    [496, 744],
    [486, 727],
    [500, 706],
    [522, 693],
  ]
  const pads =
    `<g filter="url(#fluff)">` +
    `<path d="${blob(mainPad)}" fill="url(#pad)"/>` +
    toes
      .map(([cx, cy], i) => {
        const a = [-22, -8, 8, 22][i]
        return `<ellipse cx="${cx}" cy="${cy + 2}" rx="19" ry="24" transform="rotate(${a} ${cx} ${cy})" fill="url(#pad)"/>`
      })
      .join('') +
    `<ellipse cx="535" cy="700" rx="14" ry="7" fill="#f2d6d2" opacity=".55"/>` +
    toes
      .map(
        ([cx, cy]) =>
          `<ellipse cx="${cx - 5}" cy="${cy - 7}" rx="6" ry="4" fill="#f2d6d2" opacity=".5"/>`,
      )
      .join('') +
    `</g>`
  const nearPad = (x: number, y: number) =>
    ((x - 548) / 64) ** 2 + ((y - 722) / 34) ** 2 < 1 ||
    toes.some(([cx, cy]) => Math.hypot(x - cx, (y - cy - 2) * 0.8) < 18)
  const padFluff = fur(
    rand,
    1600,
    [400, 545, 700, 790],
    (x, y) => inPaw(x, y) && !nearPad(x, y),
    furColor,
    (x) => (x - palm.x) * 0.6,
    [9, 20],
    [1.3, 2.6],
  )

  // The little maple leaf resting on the top two toes.
  const tiny =
    `<g transform="translate(550 586) rotate(-8)">` +
    `<path d="${mapleLeaf(104)}" fill="#5a2a1c" transform="translate(4 7)" opacity=".35" filter="url(#near)"/>` +
    `<path d="${mapleLeaf(104)}" fill="#c63a1d"/>` +
    `<path d="${mapleLeaf(104)}" fill="#ef7a30" opacity=".6" transform="scale(.6)"/>` +
    `<path d="${mapleVeins(104)}" stroke="#ffb067" stroke-width="2" fill="none" opacity=".85"/>` +
    `</g>`

  const leg =
    `<g filter="url(#paint)">` +
    `<g fill="url(#legBase)">${legShape}</g>` +
    shading +
    `<g filter="url(#fluff)">${coarse}</g>` +
    fine +
    pads +
    `<g filter="url(#near)" fill="none" stroke="#7c768a" stroke-width="9" opacity=".55">` +
    toes
      .map(
        ([cx, cy, rx, ry]) =>
          `<path d="M${cx - rx * 0.8} ${cy + ry * 0.55}Q${cx} ${cy + ry * 1.05} ${cx + rx * 0.8} ${cy + ry * 0.55}"/>`,
      )
      .join('') +
    `</g>` +
    padFluff +
    `<g filter="url(#fluff)">${fringe}</g>` +
    `</g>`

  const body =
    background +
    `<ellipse cx="575" cy="1080" rx="250" ry="420" fill="#050a04" opacity=".18" filter="url(#far)"/>` +
    leg +
    tiny +
    `<rect width="${W}" height="${H}" fill="url(#sun)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `<rect width="${W}" height="${H}" fill="#ffd7a8" opacity=".06"/>` +
    paintOver(W, H, 0.3, 0.02)

  return svg(W, H, defs, body)
}

/** A petunia facing (0, 0) outwards, about 32 across at scale 1. */
function petunia(
  rand: Rng,
  x: number,
  y: number,
  s: number,
  fill: string,
  vein: string,
  throat: string,
) {
  const tilt = between(rand, 0.6, 1)
  let veins = ''
  for (let i = 0; i < 5; i++) {
    const a = i * 72 + wobble(rand) * 6
    veins += `<path d="M0 -4Q2 -16 0 -27" transform="rotate(${n(a)})"/>`
  }
  return (
    `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rand() * 360)}) scale(${n(s, 2)} ${n(s * tilt, 2)})">` +
    ring(rand, 5, 30, 38, `url(#${fill})`, shade(vein, 0.3), 0, 0.6) +
    `<g stroke="${vein}" stroke-width="1.3" fill="none" opacity=".5">${veins}</g>` +
    `<circle r="7" fill="${throat}" opacity=".9"/><circle r="3" fill="#e9e08a"/>` +
    `</g>`
  )
}

export function peekingKitten() {
  const W = 736
  const H = 981
  const rand = rng(57)
  const canopy = noise2(23, 90)

  let defs =
    paintDefs(13, 4) +
    blur('far', 7) +
    blur('mid', 3.2) +
    blur('soft', 1.4) +
    blur('fluff', 0.9) +
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#f7f8f2"/><stop offset=".5" stop-color="#e3ecef"/>` +
    `<stop offset="1" stop-color="#cbdde6"/></linearGradient>` +
    `<linearGradient id="ledge" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0" stop-color="#c9c0b3"/><stop offset=".6" stop-color="#ddd5c9"/>` +
    `<stop offset="1" stop-color="#e9e3d9"/></linearGradient>` +
    `<linearGradient id="ledgeShade" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#8d8578" stop-opacity="0"/><stop offset="1" stop-color="#8d8578" stop-opacity=".45"/></linearGradient>` +
    `<radialGradient id="head" cx=".5" cy=".58" r=".6">` +
    `<stop offset="0" stop-color="#f8cf9c"/><stop offset=".55" stop-color="#eaa967"/>` +
    `<stop offset="1" stop-color="#cf8445"/></radialGradient>` +
    `<radialGradient id="iris" cx=".45" cy=".4" r=".6">` +
    `<stop offset="0" stop-color="#e3c27a"/><stop offset=".6" stop-color="#b48a45"/>` +
    `<stop offset="1" stop-color="#6e5228"/></radialGradient>` +
    `<radialGradient id="ear" cx=".5" cy=".7" r=".7">` +
    `<stop offset="0" stop-color="#f2b7ab"/><stop offset="1" stop-color="#d99278"/></radialGradient>` +
    petalGradient('pinkPetal', [
      [0, '#b43d7c'],
      [0.35, '#d873a9'],
      [0.75, '#efa9cd'],
      [1, '#f7cde2'],
    ]) +
    petalGradient('yellowPetal', [
      [0, '#c9a228'],
      [0.35, '#efd765'],
      [0.75, '#f8eba6'],
      [1, '#fcf5d0'],
    ]) +
    `<radialGradient id="glow" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="#fff8e8" stop-opacity=".3"/>` +
    `<stop offset="1" stop-color="#fff8e8" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vig" cx=".5" cy=".45" r=".8"><stop offset=".6" stop-color="#14200f" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="#14200f" stop-opacity=".35"/></radialGradient>`

  // Tree canopy seen from below: leaf clusters with sky between.
  const canopyLeaves = (
    count: number,
    colors: ReadonlyArray<string>,
    size: [number, number],
    cut: number,
  ) => {
    let out = ''
    for (let i = 0, placed = 0; i < count * 4 && placed < count; i++) {
      const x = between(rand, -30, W + 30)
      const y = between(rand, 80, H + 30)
      if (canopy(x, y) < cut) continue
      placed++
      const l = between(rand, size[0], size[1])
      out += `<path d="${petal(l, l * between(rand, 0.4, 0.6))}" transform="translate(${n(x)} ${n(y)}) rotate(${n(rand() * 360)})" fill="${pick(rand, colors)}"/>`
    }
    return out
  }
  // Branches, thick at the trunk end.
  const branch = (pts: Array<[number, number]>, w: number) =>
    [1, 0.7, 0.45]
      .map(
        (k, i) =>
          `<path d="${curve(pts)}" stroke="${['#2f2a26', '#3d3631', '#4e4640'][i]}" stroke-width="${n(w * k)}" fill="none" stroke-linecap="round"/>`,
      )
      .join('')
  const branches =
    branch(
      [
        [-20, 560],
        [90, 470],
        [190, 455],
        [300, 480],
        [420, 470],
        [560, 430],
        [760, 395],
      ],
      16,
    ) +
    branch(
      [
        [-20, 770],
        [80, 720],
        [140, 620],
        [130, 560],
      ],
      10,
    ) +
    branch(
      [
        [-20, 830],
        [110, 880],
        [230, 930],
        [330, 960],
        [420, 1000],
      ],
      18,
    ) +
    branch(
      [
        [200, 1000],
        [260, 900],
        [380, 860],
        [520, 870],
        [620, 840],
        [760, 830],
      ],
      8,
    ) +
    branch(
      [
        [300, 480],
        [340, 560],
        [330, 650],
      ],
      5,
    ) +
    branch(
      [
        [560, 430],
        [600, 520],
        [680, 560],
        [760, 590],
      ],
      5,
    ) +
    branch(
      [
        [80, 330],
        [100, 400],
        [90, 470],
      ],
      4,
    )

  const tree =
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` +
    `<g filter="url(#far)">${canopyLeaves(2600, ['#6a8a52', '#7f9d64', '#5a7a46', '#93ad78', '#4c6c3c'], [20, 46], 0.3)}</g>` +
    `<g filter="url(#mid)" opacity=".95">${branches}</g>` +
    `<g filter="url(#mid)">${canopyLeaves(1500, ['#4f7340', '#3f6134', '#61864c', '#2f4a28', '#36552c'], [14, 32], 0.45)}</g>`

  // The ledge across the top, seen from underneath.
  const edge = `M-10 -10H${W + 10}V148Q520 132 300 118T-10 92Z`
  let speckles = ''
  for (let i = 0; i < 160; i++) {
    const x = between(rand, 0, W)
    const y = between(rand, 0, 140)
    speckles += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(between(rand, 0.8, 2.4))}" fill="${pick(rand, ['#a59d90', '#b8b0a3', '#efe9df', '#958d80'])}"/>`
  }
  const ledge =
    `<g filter="url(#paintSoft)">` +
    `<path d="${edge}" fill="url(#ledge)"/>` +
    `<path d="${edge}" fill="url(#ledgeShade)"/>` +
    `<g opacity=".7">${speckles}</g>` +
    `<path d="M-10 92Q300 118 520 132T746 148" stroke="#f3eee6" stroke-width="3" fill="none" opacity=".8"/>` +
    `</g>`

  // The kitten, drawn upright around (0, 0), then turned to hang down.
  const inHead = (x: number, y: number) =>
    (x / 140) ** 2 + ((y - 4) / 124) ** 2 < 1
  const headColor = (x: number, y: number) => {
    const d = Math.hypot(x / 140, (y - 20) / 124)
    const muzzle =
      Math.hypot((Math.abs(x) - 22) / 40, (y - 46) / 30) < 1 ||
      Math.hypot(x / 40, (y - 88) / 26) < 1
    if (muzzle) return pick(rand, ['#fbe6c8', '#f7dab4', '#fff0dc'])
    // Tabby stripes on the forehead and cheeks.
    const stripe =
      (y < -40 &&
        Math.sin(x / 9 + Math.abs(x) * 0.02) > 0.55 &&
        Math.abs(x) < 70) ||
      (Math.abs(x) > 85 && Math.sin((y + Math.abs(x) * 0.6) / 10) > 0.6)
    if (stripe) return pick(rand, ['#c06a2e', '#b8642c', '#cf7a3a'])
    return shade(
      mix('#f6c58e', '#d98a48', Math.min(1, d ** 1.6)),
      wobble(rand) * 0.07,
    )
  }
  const headFur = fur(
    rand,
    3400,
    [-145, -130, 145, 130],
    inHead,
    headColor,
    (x, y) => (Math.atan2(x, -(y - 30)) * 180) / Math.PI,
    [8, 18],
    [1.6, 3],
    [0.6, 0.95],
  )
  let rim = ''
  for (let i = 0; i < 420; i++) {
    const a = between(rand, 0, 360)
    const r = (a * Math.PI) / 180
    const x = Math.cos(r) * 136
    const y = 4 + Math.sin(r) * 120
    rim += `<path d="${blade(x, y, between(rand, 10, 26), a + 90 + wobble(rand) * 15, wobble(rand) * 5, between(rand, 0.8, 1.6))}" fill="${pick(rand, ['#fff2dc', '#ffe0b8', '#f9c98f'])}" opacity="${n(between(rand, 0.5, 0.95), 2)}"/>`
  }
  const ear = (side: 1 | -1) => {
    const base: Array<[number, number]> = [
      [side * 128, -20],
      [side * 112, -100],
      [side * 92, -158],
      [side * 70, -128],
      [side * 36, -100],
    ]
    const inner: Array<[number, number]> = [
      [side * 112, -40],
      [side * 102, -100],
      [side * 90, -140],
      [side * 72, -118],
      [side * 50, -96],
    ]
    let tufts = ''
    for (let i = 0; i < 26; i++) {
      const t = rand()
      const x = side * (106 - t * 40)
      const y = -60 - t * 40
      tufts += `<path d="${blade(x, y, between(rand, 14, 28), side * between(rand, -40, 10), wobble(rand) * 6, 1)}" fill="#fff3e2" opacity=".8"/>`
    }
    return (
      `<path d="${blob(base)}" fill="#e09a5a"/>` +
      `<path d="${blob(inner)}" fill="url(#ear)"/>` +
      `<g filter="url(#fluff)">${tufts}</g>`
    )
  }
  const eye = (x: number) =>
    `<g transform="translate(${x} -6)">` +
    `<ellipse rx="35" ry="33" fill="#6a3c1c" opacity=".55" filter="url(#soft)"/>` +
    `<circle r="30" fill="url(#iris)"/>` +
    `<circle r="30" fill="none" stroke="#2e2014" stroke-width="3.4"/>` +
    `<ellipse rx="15" ry="17" fill="#1b130d"/>` +
    `<g transform="rotate(135)"><ellipse cx="-9" cy="-11" rx="8" ry="6" fill="#ffffff" opacity=".92"/>` +
    `<circle cx="10" cy="11" r="3.2" fill="#ffffff" opacity=".5"/></g>` +
    `<path d="M-27 -6Q0 -34 27 -6" stroke="#9a5a2a" stroke-width="4" fill="none" opacity=".5"/>` +
    `</g>`
  let whiskers = ''
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const y0 = 44 + i * 6
      whiskers += `<path d="M${side * 40} ${y0}Q${side * 120} ${y0 - 10 + i * 6} ${side * between(rand, 190, 240)} ${y0 - 30 + i * 14}" stroke="#fffaf0" stroke-width="1.3" fill="none" opacity=".8"/>`
    }
  }
  const face =
    `<g transform="translate(0 30) scale(1.45) translate(0 -30)"><path d="M-14 26Q0 18 14 26Q10 40 0 44Q-10 40 -14 26Z" fill="#e48c86"/>` +
    `<path d="M-8 24Q0 21 8 24" stroke="#f6b9b2" stroke-width="2" fill="none"/>` +
    `<path d="M-6 34Q0 38 6 34" stroke="#b05e58" stroke-width="2" fill="none"/></g>` +
    `<path d="M0 50V60M0 60Q-10 70 -20 64M0 60Q10 70 20 64" stroke="#9a5d4c" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
  // Neck and chest, going up towards the ledge (local +y after turning).
  const neck = `<path d="M-120 40Q-150 200 -110 330L150 330Q160 200 120 40Z" fill="#e7a462"/>`
  const neckFur = fur(
    rand,
    1500,
    [-150, 40, 160, 330],
    (x, y) => y > 60 && Math.abs(x) < 125 + (y - 40) * 0.1,
    (x, y) => {
      const s = Math.sin((y - Math.abs(x) * 0.3) / 13) > 0.6
      return s
        ? pick(rand, ['#c97434', '#be6a2e'])
        : shade(
            mix('#f2bd84', '#d98b48', Math.abs(x) / 140),
            wobble(rand) * 0.07,
          )
    },
    (x) => 180 + x * 0.2,
    [12, 24],
    [2, 3.4],
  )
  defs += `<clipPath id="belowLedge"><path d="M-10 92Q300 118 520 132T746 148V${H}H-10Z"/></clipPath>`
  const kitten =
    `<g clip-path="url(#belowLedge)"><g transform="translate(346 316) rotate(225)">` +
    neck +
    `<g filter="url(#fluff)">${neckFur}</g></g>` +
    `<path d="M380 132Q500 140 600 150" stroke="#7a5a3a" stroke-width="10" opacity=".25" filter="url(#mid)" fill="none"/></g>` +
    `<g transform="translate(346 316) rotate(225)">` +
    ear(-1) +
    ear(1) +
    `<ellipse cx="0" cy="4" rx="140" ry="124" fill="url(#head)"/>` +
    `<g filter="url(#fluff)">${headFur}</g>` +
    `<g filter="url(#fluff)">${rim}</g>` +
    eye(-48) +
    eye(48) +
    face +
    `<g filter="url(#fluff)">${whiskers}</g>` +
    `</g>`

  // Petunias spilling over the ledge, left and right.
  const foliage = (box: [number, number, number, number], count: number) => {
    let out = ''
    for (let i = 0; i < count; i++) {
      const x = between(rand, box[0], box[2])
      const y = between(rand, box[1], box[3])
      const l = between(rand, 22, 46)
      out += `<path d="${petal(l, l * between(rand, 0.38, 0.55))}" transform="translate(${n(x)} ${n(y)}) rotate(${n(between(rand, 120, 240))})" fill="${pick(rand, ['#5f8a3e', '#4a7432', '#7aa152', '#3e6229', '#8db462'])}"/>`
    }
    return out
  }
  const stems = (box: [number, number, number, number], count: number) => {
    let out = ''
    for (let i = 0; i < count; i++) {
      const x = between(rand, box[0], box[2])
      out += `<path d="${curve([
        [x, box[1]],
        [x + wobble(rand) * 30, box[1] + 60],
        [x + wobble(rand) * 40, between(rand, box[1] + 80, box[3])],
      ])}" stroke="#5c8240" stroke-width="2.4" fill="none"/>`
    }
    return out
  }
  const P = (x: number, y: number, s: number, kind: 'p' | 'y') =>
    kind === 'p'
      ? petunia(rand, x, y, s, 'pinkPetal', '#9c2d66', '#c9568f')
      : petunia(rand, x, y, s, 'yellowPetal', '#b08f22', '#d8bf4c')
  const flowersLeft =
    stems([0, 60, 230, 260], 10) +
    foliage([-10, 50, 210, 250], 70) +
    P(150, 100, 1.05, 'y') +
    P(70, 70, 0.95, 'y') +
    P(40, 150, 1.2, 'p') +
    P(120, 175, 1.1, 'p') +
    P(28, 245, 1.05, 'p') +
    foliage([60, 190, 200, 270], 14)
  const flowersRight =
    stems([520, 140, 736, 360], 9) +
    foliage([530, 140, 750, 360], 70) +
    P(560, 288, 1.25, 'y') +
    P(640, 210, 0.95, 'y') +
    P(690, 278, 1.2, 'p') +
    P(612, 352, 1.05, 'p') +
    P(722, 380, 1.0, 'p') +
    foliage([600, 300, 736, 400], 12)

  const body =
    tree +
    `<g filter="url(#paint)">` +
    ledge +
    kitten +
    flowersLeft +
    flowersRight +
    `</g>` +
    `<rect width="${W}" height="${H}" fill="url(#glow)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `<rect width="${W}" height="${H}" fill="#ffd7a8" opacity=".06"/>` +
    paintOver(W, H, 0.28, 0.02)

  return svg(W, H, defs, body)
}

export const ALL = { 'autumn-paw': autumnPaw, 'peeking-kitten': peekingKitten }
