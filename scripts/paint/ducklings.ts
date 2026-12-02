// Ducklings: one standing on a white cloth in the garden, one in a frog hat
// tucked under a blanket.
import {
  between,
  blob,
  blur,
  curve,
  n,
  paintDefs,
  paintOver,
  petal,
  pick,
  rng,
  svg,
  wobble,
} from './lib.ts'
import type { Rng } from './lib.ts'

type Ell = { cx: number; cy: number; rx: number; ry: number }

/** Strokes grouped by color (and opacity), so the SVG stays small. */
class Strokes {
  groups = new Map<string, Array<string>>()
  add(color: string, width: number, d: string, opacity = 1) {
    const key = `${color}|${n(width, 1)}|${n(opacity, 2)}`
    let list = this.groups.get(key)
    if (!list) this.groups.set(key, (list = []))
    list.push(d)
  }
  toString() {
    let out = ''
    for (const [key, list] of this.groups) {
      const [color, width, opacity] = key.split('|')
      out += `<path d="${list.join('')}" stroke="${color}" stroke-width="${width}" fill="none" stroke-linecap="round"${opacity !== '1' ? ` opacity="${opacity}"` : ''}/>`
    }
    return out
  }
}

type Fluff = {
  /** How many strokes inside the shape, and around its edge. */
  inner: number
  rim: number
  len: [number, number]
  width: [number, number]
  /** Pull towards straight down, 0 to 1. */
  down: number
  color: (x: number, y: number, rim: boolean) => string
  rimOpacity?: number
  /** Leave out strokes whose start is here. */
  skip?: (x: number, y: number) => boolean
}

/** Down: short strokes over an ellipse, pointing out from its middle. */
function fluff(rand: Rng, e: Ell, f: Fluff, s = new Strokes()) {
  const one = (rim: boolean) => {
    const t = rand() * Math.PI * 2
    const r = rim ? between(rand, 0.86, 1.02) : Math.sqrt(rand()) * 0.95
    const x = e.cx + Math.cos(t) * e.rx * r
    const y = e.cy + Math.sin(t) * e.ry * r
    if (f.skip?.(x, y)) return
    // Out along the ellipse's normal, pulled down a little, more near the middle.
    let a = Math.atan2(Math.sin(t) / e.ry, Math.cos(t) / e.rx)
    const pull = f.down * (1 - r * 0.6)
    a = Math.atan2(Math.sin(a) * (1 - pull) + pull, Math.cos(a) * (1 - pull))
    a += wobble(rand) * (rim ? 0.35 : 0.6)
    const len =
      between(rand, f.len[0], f.len[1]) * (rim ? 0.95 : 0.5 + r * 0.55)
    const ex = x + Math.cos(a) * len
    const ey = y + Math.sin(a) * len
    const bend = wobble(rand) * len * 0.25
    const mx = (x + ex) / 2 - Math.sin(a) * bend
    const my = (y + ey) / 2 + Math.cos(a) * bend
    s.add(
      f.color(x, y, rim),
      between(rand, f.width[0], f.width[1]) * (rim ? 0.55 : 1),
      `M${n(x)} ${n(y)}Q${n(mx)} ${n(my)} ${n(ex)} ${n(ey)}`,
      rim ? (f.rimOpacity ?? 0.85) : 1,
    )
  }
  for (let i = 0; i < f.inner; i++) one(false)
  for (let i = 0; i < f.rim; i++) one(true)
  return s
}

/** Points around an ellipse, a little uneven, for `blob`. */
function ring(
  rand: Rng,
  e: Ell,
  count: number,
  jitter: number,
  stretch?: (t: number) => number,
): Array<[number, number]> {
  return Array.from({ length: count }, (_, i) => {
    const t = (i / count) * Math.PI * 2
    const k = (stretch?.(t) ?? 1) * (1 + wobble(rand) * jitter)
    return [e.cx + Math.cos(t) * e.rx * k, e.cy + Math.sin(t) * e.ry * k] as [
      number,
      number,
    ]
  })
}

const radial = (
  id: string,
  stops: ReadonlyArray<[number, string, number?]>,
  cx = 0.5,
  cy = 0.5,
  r = 0.5,
) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">` +
  stops
    .map(
      ([o, c, a]) =>
        `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`,
    )
    .join('') +
  `</radialGradient>`

const linear = (
  id: string,
  stops: ReadonlyArray<[number, string, number?]>,
  x1 = 0,
  y1 = 0,
  x2 = 0,
  y2 = 1,
) =>
  `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` +
  stops
    .map(
      ([o, c, a]) =>
        `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`,
    )
    .join('') +
  `</linearGradient>`

/** A webbed foot: three toes fanned out from (x, y), pointing at `angle`. */
function foot(x: number, y: number, angle: number, size: number) {
  const toes = [-34, 0, 34].map((a) => {
    const r = ((angle + a) * Math.PI) / 180
    return [x + Math.sin(r) * size, y + Math.cos(r) * size * 0.55] as [
      number,
      number,
    ]
  })
  // The web: from the heel out to each toe tip, scalloped between them.
  const [l, m, rt] = toes
  const web =
    `M${n(x - 6)} ${n(y - 4)}` +
    `L${n(l[0])} ${n(l[1])}` +
    `Q${n((l[0] + m[0]) / 2)} ${n((l[1] + m[1]) / 2 - 6)} ${n(m[0])} ${n(m[1])}` +
    `Q${n((m[0] + rt[0]) / 2)} ${n((m[1] + rt[1]) / 2 - 6)} ${n(rt[0])} ${n(rt[1])}` +
    `L${n(x + 6)} ${n(y - 4)}Z`
  const bones = toes
    .map(
      ([tx, ty]) =>
        `M${n(x)} ${n(y)}Q${n((x + tx) / 2)} ${n((y + ty) / 2 - 3)} ${n(tx)} ${n(ty)}`,
    )
    .join('')
  return { web, bones, toes }
}

export function duckling() {
  const W = 720
  const H = 1280
  const rand = rng(41)

  const defs =
    paintDefs(9, 4) +
    blur('far', 9) +
    blur('mid', 4) +
    blur('near', 1.6) +
    blur('soft', 2.5) +
    blur('shadow', 14) +
    blur('glow', 18) +
    radial(
      'bodyBase',
      [
        [0, '#fff3b0'],
        [0.55, '#f6df7a'],
        [1, '#e3c056'],
      ],
      0.45,
      0.35,
      0.7,
    ) +
    radial(
      'headBase',
      [
        [0, '#fff6c0'],
        [0.6, '#f7e286'],
        [1, '#e8c962'],
      ],
      0.45,
      0.35,
      0.7,
    ) +
    linear(
      'bill',
      [
        [0, '#f5b48c'],
        [0.5, '#ee9f7c'],
        [1, '#de8a6c'],
      ],
      0,
      0,
      0.4,
      1,
    ) +
    linear(
      'leg',
      [
        [0, '#f3a43c'],
        [1, '#e48a22'],
      ],
      0,
      0,
      1,
      0,
    ) +
    linear('web', [
      [0, '#f6b04a'],
      [1, '#e8892a'],
    ]) +
    linear('cloth', [
      [0, '#fbfaf7'],
      [0.45, '#f1efeb'],
      [1, '#dfe0e2'],
    ]) +
    linear('arm', [
      [0, '#d2a690'],
      [0.6, '#c49481'],
      [1, '#a98172'],
    ]) +
    linear('sky', [
      [0, '#3f3e28'],
      [0.5, '#35331f'],
      [1, '#232216'],
    ]) +
    radial(
      'sun',
      [
        [0, '#fff2c4', 0.3],
        [0.5, '#fff2c4', 0.06],
        [1, '#fff2c4', 0],
      ],
      0.75,
      0.08,
      0.9,
    ) +
    radial(
      'vig',
      [
        [0.55, '#1a1608', 0],
        [1, '#1a1608', 0.45],
      ],
      0.5,
      0.45,
      0.78,
    )

  // Out-of-focus shrubs: blobs of olive and brown, dark gaps, sunny spots.
  let far = ''
  for (let i = 0; i < 260; i++) {
    const x = between(rand, -40, W + 40)
    const y = between(rand, -40, H * 0.72)
    const r = between(rand, 14, 46)
    const c = pick(rand, [
      '#5d5c36',
      '#6c6940',
      '#4a4730',
      '#7a7650',
      '#3a3826',
      '#4f4836',
      '#1f1f15',
      '#272418',
      '#1a1a12',
    ])
    far += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r)}" ry="${n(r * between(rand, 0.6, 1))}" fill="${c}" transform="rotate(${n(rand() * 180)} ${n(x)} ${n(y)})"/>`
  }
  let spots = ''
  for (let i = 0; i < 45; i++) {
    const x = between(rand, -20, W + 20)
    const y = between(rand, -20, H * 0.6)
    spots += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(between(rand, 3, 9))}" fill="${pick(rand, ['#d8d3a0', '#c9c58e', '#e9e3b4', '#b9b582'])}" opacity="${n(between(rand, 0.4, 0.9), 2)}"/>`
  }
  // Twigs: thin branching lines.
  const twigs = new Strokes()
  for (let i = 0; i < 70; i++) {
    let x = between(rand, -40, W + 40)
    let y = between(rand, 0, H * 0.66)
    let a = between(rand, -Math.PI, 0)
    const pts: Array<[number, number]> = [[x, y]]
    for (let k = 0; k < 5; k++) {
      const len = between(rand, 25, 60)
      a += wobble(rand) * 0.7
      x += Math.cos(a) * len
      y += Math.sin(a) * len
      pts.push([x, y])
      if (rand() < 0.4) {
        const b = a + wobble(rand) * 1.4
        twigs.add(
          pick(rand, ['#8b7d66', '#a39a84', '#6e6252']),
          between(rand, 1.2, 2.4),
          `M${n(x)} ${n(y)}l${n(Math.cos(b) * len * 0.8)} ${n(Math.sin(b) * len * 0.8)}`,
        )
      }
    }
    twigs.add(
      pick(rand, ['#8b7d66', '#a39a84', '#6e6252', '#bdb39a']),
      between(rand, 1.6, 3.4),
      curve(pts),
    )
  }
  // Small leaves on the twigs, a bit sharper.
  let midLeaves = ''
  for (let i = 0; i < 420; i++) {
    const x = between(rand, -20, W + 20)
    const y = between(rand, -20, H * 0.62)
    const len = between(rand, 8, 18)
    midLeaves += `<path d="${petal(len, len * 0.45)}" transform="translate(${n(x)} ${n(y)}) rotate(${n(rand() * 360)})" fill="${pick(rand, ['#7a7a45', '#8e8a52', '#5f5f36', '#a29c62', '#4d4a2e'])}"/>`
  }
  // Grey stones, dim, behind the plant on the right.
  const stones =
    `<path d="${blob([
      [520, 560],
      [610, 530],
      [700, 545],
      [760, 600],
      [740, 660],
      [600, 660],
      [520, 630],
    ])}" fill="#3c3a31"/>` +
    `<path d="${blob([
      [540, 565],
      [620, 545],
      [690, 560],
      [700, 590],
      [610, 600],
      [545, 600],
    ])}" fill="#4d4b41" opacity=".7"/>`

  // The fresh green plant on the right edge.
  let plant = ''
  for (let i = 0; i < 150; i++) {
    const x = between(rand, 540, W + 30)
    const y = between(rand, 600, 890)
    if ((x - 760) ** 2 / 230 ** 2 + (y - 760) ** 2 / 170 ** 2 > 1) continue
    const len = between(rand, 18, 36)
    plant += `<path d="${petal(len, len * 0.62)}" transform="translate(${n(x)} ${n(y)}) rotate(${n(between(rand, -120, 120))})" fill="${pick(rand, ['#5f9a3c', '#7cb24e', '#3f7a2c', '#8fc25e', '#4d8a34', '#2f5f22'])}"/>`
  }

  // The arm, coming in from the left behind the cloth.
  const arm =
    `<path d="M-30 580C80 585 180 630 260 690C310 730 332 790 334 845L150 860C110 820 60 790 -30 790Z" fill="url(#arm)"/>` +
    `<path d="M-30 800C70 800 120 830 150 870" stroke="#9c6c5c" stroke-width="40" fill="none" opacity=".35" filter="url(#glow)"/>` +
    `<path d="M-30 600C60 605 160 650 250 712" stroke="#ecc3ae" stroke-width="26" fill="none" opacity=".45" filter="url(#glow)"/>`

  // The cloth: a rumpled top edge and soft folds.
  const clothTop: Array<[number, number]> = [
    [-40, 820],
    [60, 812],
    [170, 826],
    [280, 846],
    [420, 862],
    [560, 878],
    [680, 870],
    [770, 884],
    [770, 1320],
    [-40, 1320],
  ]
  let folds = ''
  const foldShapes: Array<[string, string, number]> = [
    [
      'M-20 960C120 930 260 980 380 1060C300 1100 120 1080 -20 1040Z',
      '#c9cdd6',
      0.55,
    ],
    [
      'M420 1000C520 960 640 990 760 960L760 1060C640 1080 520 1060 420 1000Z',
      '#ccd0d8',
      0.5,
    ],
    ['M-20 1160C160 1120 380 1170 560 1230L560 1300L-20 1300Z', '#c4c8d2', 0.5],
    ['M80 880C200 870 300 900 360 930C260 940 160 920 80 880Z', '#ffffff', 0.9],
    [
      'M470 1100C560 1070 680 1090 760 1080L760 1150C660 1150 560 1140 470 1100Z',
      '#ffffff',
      0.85,
    ],
    [
      'M150 1040C260 1030 360 1060 430 1100C330 1110 230 1080 150 1040Z',
      '#ffffff',
      0.8,
    ],
  ]
  for (const [d, c, o] of foldShapes)
    folds += `<path d="${d}" fill="${c}" opacity="${o}"/>`
  // Creases: soft cool lines with a bright edge above each.
  let foldLines = ''
  const creases: Array<Array<[number, number]>> = [
    [
      [-20, 900],
      [90, 880],
      [200, 905],
      [300, 950],
    ],
    [
      [40, 1000],
      [170, 980],
      [280, 1010],
      [360, 1070],
    ],
    [
      [470, 950],
      [560, 925],
      [660, 940],
      [760, 920],
    ],
    [
      [500, 1040],
      [600, 1020],
      [700, 1035],
      [760, 1030],
    ],
    [
      [-20, 1130],
      [120, 1100],
      [260, 1130],
      [420, 1190],
    ],
    [
      [380, 1240],
      [480, 1200],
      [620, 1215],
      [760, 1190],
    ],
    [
      [560, 880],
      [620, 905],
      [700, 905],
    ],
  ]
  for (const c of creases) {
    foldLines += `<path d="${curve(c)}" stroke="#b9bfcc" stroke-width="34" fill="none" opacity=".45" stroke-linecap="round"/>`
    foldLines += `<path d="${curve(c.map(([x, y]) => [x, y - 26] as [number, number]))}" stroke="#ffffff" stroke-width="22" fill="none" opacity=".75" stroke-linecap="round"/>`
  }
  // Cotton weave: faint short dashes.
  const weave = new Strokes()
  for (let i = 0; i < 900; i++) {
    const x = between(rand, -10, W + 10)
    const y = between(rand, 830, H + 10)
    const a = between(rand, -0.3, 0.3)
    const len = between(rand, 4, 10)
    weave.add(
      pick(rand, ['#d9dbe0', '#ffffff', '#cfd2d8']),
      0.9,
      `M${n(x)} ${n(y)}l${n(Math.cos(a) * len)} ${n(Math.sin(a) * len)}`,
      0.6,
    )
  }

  // The duckling.
  const body: Ell = { cx: 356, cy: 712, rx: 192, ry: 152 }
  const chest: Ell = { cx: 362, cy: 640, rx: 120, ry: 96 }
  const head: Ell = { cx: 358, cy: 470, rx: 86, ry: 96 }

  const yellow = (x: number, y: number, rim: boolean, e: Ell) => {
    const dy = (y - e.cy) / e.ry
    const dx = (x - e.cx) / e.rx
    if (rim) return pick(rand, ['#fff7cc', '#fff2b4', '#fde68c', '#fffbe0'])
    const t = dy * 0.6 + dx * 0.15 + wobble(rand) * 0.25
    if (t < -0.35) return pick(rand, ['#fff6c4', '#fff1ae'])
    if (t < 0.05) return pick(rand, ['#f9e796', '#fbeca6', '#f5df82'])
    if (t < 0.4) return pick(rand, ['#f0d470', '#f3da7c', '#ead06a'])
    return pick(rand, ['#e2c25a', '#d9b752', '#e8ca62'])
  }

  const bodyFluff = fluff(rand, body, {
    inner: 2600,
    rim: 1300,
    len: [10, 22],
    width: [1.2, 2.6],
    down: 0.45,
    color: (x, y, rim) => yellow(x, y, rim, body),
    rimOpacity: 0.55,
  })
  fluff(
    rand,
    chest,
    {
      inner: 900,
      rim: 0,
      len: [8, 16],
      width: [1.2, 2.4],
      down: 0.6,
      color: (x, y) => yellow(x, y - 60, false, body),
    },
    bodyFluff,
  )
  const headFluff = fluff(rand, head, {
    inner: 1500,
    rim: 900,
    len: [7, 15],
    width: [1, 2.2],
    down: 0.25,
    color: (x, y, rim) => yellow(x, y, rim, head),
    rimOpacity: 0.55,
  })

  const neckFluff = fluff(
    rand,
    { cx: 360, cy: 566, rx: 80, ry: 46 },
    {
      inner: 500,
      rim: 200,
      len: [8, 14],
      width: [1, 2.2],
      down: 0.5,
      color: (x, y, rim) => yellow(x, y, rim, head),
      rimOpacity: 0.5,
    },
  )

  // Legs and feet.
  const left = foot(280, 872, -30, 96)
  const right = foot(406, 880, 28, 90)
  const feet =
    `<path d="M268 830L266 880L290 884L294 834Z" fill="url(#leg)"/>` +
    `<path d="M394 840L394 890L416 892L420 846Z" fill="url(#leg)"/>` +
    `<path d="${left.web}" fill="url(#web)"/>` +
    `<path d="${right.web}" fill="url(#web)"/>` +
    `<path d="${left.bones}${right.bones}" stroke="#d27a1c" stroke-width="2.4" fill="none" opacity=".55"/>` +
    [...left.toes, ...right.toes]
      .map(
        ([x, y]) =>
          `<circle cx="${n(x)}" cy="${n(y)}" r="3.4" fill="#c56a18"/>`,
      )
      .join('')

  // Bill: pointing down and a little to the right.
  const bill =
    `<path d="M344 530C354 516 386 516 400 532C416 552 422 588 414 604C404 620 378 618 366 602C352 584 338 550 344 530Z" fill="url(#bill)"/>` +
    `<path d="M350 532C364 522 386 524 396 536" stroke="#f9cfa4" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>` +
    `<path d="M366 602C378 616 404 618 414 604" stroke="#c9704a" stroke-width="3" fill="none" opacity=".6"/>` +
    `<ellipse cx="364" cy="548" rx="2" ry="3.2" fill="#b8664a" transform="rotate(-20 362 548)"/>` +
    `<ellipse cx="388" cy="548" rx="2" ry="3.2" fill="#b8664a" transform="rotate(20 392 548)"/>`
  const eye =
    `<ellipse cx="322" cy="494" rx="9.5" ry="11.5" fill="#1b1714" transform="rotate(-10 322 494)"/>` +
    `<circle cx="319" cy="490" r="3" fill="#ffffff" opacity=".85"/>` +
    `<ellipse cx="322" cy="494" rx="15" ry="16" fill="none" stroke="#e8c962" stroke-width="3" opacity=".5"/>`

  const duck =
    // Glow behind, from the sun coming through the fluff.
    `<ellipse cx="358" cy="640" rx="250" ry="290" fill="#fff4c0" opacity=".28" filter="url(#glow)"/>` +
    `<path d="${blob(ring(rand, body, 18, 0.03, (t) => 1 + 0.08 * Math.sin(t)))}" fill="url(#bodyBase)"/>` +
    `<ellipse cx="${chest.cx}" cy="${chest.cy}" rx="${chest.rx}" ry="${chest.ry}" fill="url(#bodyBase)"/>` +
    // Shadow under the body, for its roundness.
    `<ellipse cx="352" cy="848" rx="160" ry="34" fill="#c9a446" opacity=".35" filter="url(#glow)"/>` +
    // A stubby wing on the right.
    `<path d="M470 650C520 680 540 740 515 790C495 760 470 720 455 690Z" fill="#e6c862" opacity=".7" filter="url(#near)"/>` +
    bodyFluff +
    `<path d="M470 660C512 690 528 740 512 784" stroke="#d6b44e" stroke-width="3" fill="none" opacity=".5" filter="url(#near)"/>` +
    `<ellipse cx="${head.cx}" cy="${head.cy}" rx="${head.rx}" ry="${head.ry}" fill="url(#headBase)"/>` +
    // The neck, blending head into body.
    `<ellipse cx="360" cy="566" rx="78" ry="44" fill="#f8e48a" filter="url(#soft)"/>` +
    neckFluff +
    headFluff +
    // Soft shade under the cheek, behind the bill.
    `<ellipse cx="392" cy="560" rx="50" ry="28" fill="#d8b752" opacity=".45" filter="url(#soft)"/>` +
    eye +
    bill

  const shadow = `<path d="M230 920C300 900 430 905 470 930C520 990 470 1130 360 1220C260 1260 150 1200 160 1100C170 1020 190 950 230 920Z" fill="#8c93a6" opacity=".38" filter="url(#glow)"/>`

  const content =
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` +
    `<g filter="url(#far)">${far}${spots}</g>` +
    `<g filter="url(#far)">${stones}</g>` +
    `<g filter="url(#mid)">${twigs.toString()}${midLeaves.toString()}</g>` +
    `<g filter="url(#near)">${plant}</g>` +
    `<g filter="url(#mid)">${arm}</g>` +
    `<g filter="url(#paintSoft)"><path d="${blob(clothTop)}" fill="url(#cloth)"/>` +
    `<g filter="url(#mid)">${folds}</g><g filter="url(#glow)">${foldLines.toString()}</g>${weave.toString()}</g>` +
    shadow +
    `<g filter="url(#paint)">${duck}${feet}</g>`

  const out =
    content +
    `<rect width="${W}" height="${H}" fill="url(#sun)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `<rect width="${W}" height="${H}" fill="#ffd7a8" opacity=".06"/>` +
    paintOver(W, H, 0.28, 0.05)

  return svg(W, H, defs, out)
}

/**
 * Crochet: rows of little stitches over a dome sitting on (cx, cy), `rx`
 * wide and `ry` tall, tipped by `tilt` degrees. Lit from the upper left.
 */
function crochet(
  rand: Rng,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tilt: number,
  colors: { light: string; mid: string; dark: string; deep: string },
) {
  const s = new Strokes()
  const rows = Math.round(ry / 9)
  const t = (tilt * Math.PI) / 180
  for (let k = 0; k < rows; k++) {
    const phi = ((k + 0.5) / rows) * (Math.PI / 2) * 0.97
    const around = Math.max(4, Math.round((Math.PI * rx * Math.cos(phi)) / 9))
    for (let j = 0; j < around; j++) {
      const th = -Math.PI / 2 + ((j + 0.5 + (k % 2) * 0.5) / around) * Math.PI
      // On the dome, seen a little from above.
      const lx = rx * Math.cos(phi) * Math.sin(th)
      const ly = -ry * Math.sin(phi) + 0.18 * ry * Math.cos(phi) * Math.cos(th)
      const x = cx + lx * Math.cos(t) - ly * Math.sin(t)
      const y = cy + lx * Math.sin(t) + ly * Math.cos(t)
      // Light: facing up-left is brighter.
      const lit = -Math.sin(th) * 0.5 + Math.sin(phi) * 0.6 + wobble(rand) * 0.2
      const c =
        lit > 0.55
          ? colors.light
          : lit > 0.15
            ? colors.mid
            : lit > -0.25
              ? colors.dark
              : colors.deep
      // A stitch: a short "V" along the row.
      const along = th + Math.PI / 2
      const dx = Math.cos(along + t) * 3.4 * Math.cos(th) + 3.4 * Math.cos(t)
      const dy = 3.2
      s.add(
        c,
        2.6,
        `M${n(x - dx)} ${n(y - dy)}L${n(x)} ${n(y + 1.5)}L${n(x + dx)} ${n(y - dy)}`,
      )
    }
  }
  return s
}

export function frogHatDuckling() {
  const W = 720
  const H = 1280
  const rand = rng(53)

  const defs =
    paintDefs(11, 4) +
    blur('mid', 4) +
    blur('near', 1.5) +
    blur('soft', 3) +
    blur('wide', 12) +
    blur('huge', 26) +
    [8, 14, 22]
      .map(
        (sd) =>
          `<filter id="u${sd}" filterUnits="userSpaceOnUse" x="-200" y="-200" width="${W + 400}" height="${H + 400}"><feGaussianBlur stdDeviation="${sd}"/></filter>`,
      )
      .join('') +
    linear('sheetTop', [
      [0, '#f2f1ee'],
      [0.6, '#e9e8e5'],
      [1, '#dcdcda'],
    ]) +
    linear('floor', [
      [0, '#e4e3e0'],
      [0.3, '#f1f0ec'],
      [1, '#e9e8e4'],
    ]) +
    linear(
      'wall',
      [
        [0, '#fbfaf8'],
        [0.6, '#eeedea'],
        [1, '#d4d4d3'],
      ],
      0,
      0,
      1,
      0,
    ) +
    radial(
      'duckBody',
      [
        [0, '#f8dc86'],
        [0.6, '#efc967'],
        [1, '#d9ab48'],
      ],
      0.4,
      0.35,
      0.7,
    ) +
    radial(
      'duckHead',
      [
        [0, '#fae291'],
        [0.6, '#f1cd6c'],
        [1, '#ddaf4d'],
      ],
      0.55,
      0.35,
      0.75,
    ) +
    linear(
      'bill',
      [
        [0, '#f7c09c'],
        [0.5, '#f2ac8c'],
        [1, '#e99a80'],
      ],
      0,
      0,
      0.3,
      1,
    ) +
    radial(
      'hat',
      [
        [0, '#9ccd4e'],
        [0.6, '#79b136'],
        [1, '#4f8a22'],
      ],
      0.35,
      0.3,
      0.8,
    ) +
    radial(
      'ball',
      [
        [0, '#9fd052'],
        [0.6, '#73ab32'],
        [1, '#4a8220'],
      ],
      0.35,
      0.3,
      0.75,
    ) +
    radial(
      'felt',
      [
        [0, '#ffffff'],
        [0.75, '#f3f2ee'],
        [1, '#d8d7d2'],
      ],
      0.4,
      0.35,
      0.7,
    ) +
    radial(
      'warm',
      [
        [0, '#fff1d6', 0.35],
        [0.6, '#fff1d6', 0.08],
        [1, '#fff1d6', 0],
      ],
      0.3,
      0.3,
      0.9,
    ) +
    radial(
      'vig',
      [
        [0.6, '#3a3128', 0],
        [1, '#3a3128', 0.35],
      ],
      0.45,
      0.5,
      0.8,
    )

  // A soft, round fold of cloth along the points: shade below-right, light
  // above-left.
  const fold = (
    pts: Array<[number, number]>,
    w: number,
    dark = '#b4b3af',
    k = 1,
  ) => {
    const off = (dx: number, dy: number) =>
      curve(pts.map(([x, y]) => [x + dx, y + dy] as [number, number]))
    return (
      `<path d="${off(w * 0.28, w * 0.3)}" stroke="${dark}" stroke-width="${n(w)}" fill="none" stroke-linecap="round" opacity="${n(0.6 * k, 2)}" filter="url(#u${w > 75 ? 22 : 14})"/>` +
      `<path d="${off(-w * 0.18, -w * 0.2)}" stroke="#fdfcfa" stroke-width="${n(w * 0.7)}" fill="none" stroke-linecap="round" opacity="${n(0.9 * k, 2)}" filter="url(#u${w > 75 ? 14 : 8})"/>`
    )
  }

  // Sheets behind: a tent of cloth over the duckling, folds lit from the left.
  const back =
    `<rect width="${W}" height="${H}" fill="url(#sheetTop)"/>` +
    // The hollow the duckling sits in, in shade.
    `<path d="M80 380C260 330 460 350 580 400C620 520 610 680 570 800C420 840 220 830 80 780C40 640 40 500 80 380Z" fill="#cbc9c4" filter="url(#u22)"/>` +
    `<path d="M400 360C490 360 560 390 590 440C600 520 590 600 560 640C480 590 430 500 400 360Z" fill="#aeaca7" filter="url(#u22)"/>` +
    `<g filter="url(#paintSoft)">` +
    fold(
      [
        [-60, 110],
        [180, 70],
        [440, 110],
        [780, 230],
      ],
      110,
    ) +
    fold(
      [
        [-60, 290],
        [140, 250],
        [330, 280],
        [500, 360],
      ],
      80,
    ) +
    // A bright bulge of sheet on the left.
    fold(
      [
        [-60, 620],
        [60, 590],
        [150, 640],
        [180, 740],
        [140, 820],
      ],
      90,
    ) +
    `</g>`

  // The blanket wall on the right, draped over the duckling's back.
  const wall =
    `<g filter="url(#paintSoft)">` +
    `<path d="M540 140C600 250 570 360 556 430C548 520 600 620 606 760C612 900 590 1060 620 1320L780 1320L780 120Z" fill="url(#wall)"/>` +
    fold(
      [
        [620, 160],
        [650, 300],
        [630, 440],
        [660, 560],
      ],
      90,
    ) +
    fold(
      [
        [730, 180],
        [700, 340],
        [730, 500],
        [720, 640],
      ],
      80,
      '#bdbcb8',
    ) +
    fold(
      [
        [650, 640],
        [690, 800],
        [670, 960],
        [700, 1120],
        [690, 1300],
      ],
      90,
    ) +
    fold(
      [
        [580, 440],
        [618, 560],
        [630, 700],
        [612, 860],
        [640, 960],
      ],
      60,
    ) +
    `<path d="M540 140C600 250 570 360 556 430C548 520 600 620 606 760C612 900 590 1060 620 1320" stroke="#9f9e9a" stroke-width="18" fill="none" opacity=".4" filter="url(#u8)"/>` +
    `</g>`

  // The sheet under the duckling.
  const floor =
    `<g filter="url(#paintSoft)">` +
    `<path d="M-40 820C120 800 300 830 450 860C540 870 600 860 620 860L620 1320L-40 1320Z" fill="url(#floor)" filter="url(#u8)"/>` +
    fold(
      [
        [-60, 920],
        [120, 900],
        [300, 925],
        [400, 965],
      ],
      60,
      '#cfcec9',
      0.8,
    ) +
    fold(
      [
        [-60, 836],
        [150, 818],
        [320, 842],
        [470, 872],
      ],
      46,
      '#c9c8c3',
      0.9,
    ) +
    fold(
      [
        [-60, 1070],
        [160, 1040],
        [380, 1090],
        [640, 1200],
      ],
      80,
      '#c4c3bf',
    ) +
    `</g>`

  // The duckling, lying down.
  const body: Ell = { cx: 440, cy: 738, rx: 182, ry: 148 }
  const head: Ell = { cx: 318, cy: 650, rx: 128, ry: 118 }
  const tone = (x: number, y: number, rim: boolean, e: Ell) => {
    if (rim) return pick(rand, ['#fae6a0', '#f6dc8c', '#fff0bc'])
    const t =
      ((y - e.cy) / e.ry) * 0.55 +
      ((x - e.cx) / e.rx) * 0.25 +
      wobble(rand) * 0.22
    if (t < -0.35) return pick(rand, ['#fbe49a', '#f9df8e'])
    if (t < 0.05) return pick(rand, ['#f3d176', '#f6d77f', '#efcb6c'])
    if (t < 0.4) return pick(rand, ['#e8bf5c', '#ebc462', '#e2b955'])
    return pick(rand, ['#d6a849', '#dcb04f', '#cf9f42'])
  }
  const bodyFluff = fluff(rand, body, {
    inner: 3000,
    rim: 600,
    len: [6, 12],
    width: [1.2, 2.4],
    down: 0.35,
    color: (x, y, rim) => tone(x, y, rim, body),
    rimOpacity: 0.5,
  })
  const headFluff = fluff(rand, head, {
    inner: 2200,
    rim: 500,
    len: [5, 10],
    width: [1, 2.2],
    down: 0.2,
    color: (x, y, rim) => tone(x, y, rim, head),
    rimOpacity: 0.5,
  })

  const bill =
    `<path d="M234 690C262 664 342 666 364 692C366 712 344 726 340 746C338 766 344 784 330 800C314 818 282 818 268 802C252 786 260 766 258 746C256 726 232 712 234 690Z" fill="url(#bill)"/>` +
    `<ellipse cx="299" cy="806" rx="20" ry="9" fill="#d98470" opacity=".75"/>` +
    `<path d="M240 700C250 716 258 728 262 744M358 702C348 718 340 730 336 746" stroke="#c97b64" stroke-width="2.4" fill="none" opacity=".6"/>` +
    `<ellipse cx="296" cy="700" rx="46" ry="14" fill="#fbd2bb" opacity=".5" filter="url(#soft)"/>` +
    `<ellipse cx="280" cy="706" rx="1.8" ry="3.2" fill="#b8625a" transform="rotate(-15 284 710)"/>` +
    `<ellipse cx="318" cy="707" rx="1.8" ry="3.2" fill="#b8625a" transform="rotate(15 312 711)"/>`
  const eyes =
    `<ellipse cx="354" cy="636" rx="10" ry="11.5" fill="#1a1512"/>` +
    `<circle cx="351" cy="632" r="3" fill="#ffffff" opacity=".85"/>` +
    `<ellipse cx="226" cy="652" rx="6" ry="8.5" fill="#1a1512" opacity=".9"/>` +
    `<circle cx="225" cy="649" r="1.8" fill="#ffffff" opacity=".7"/>`

  // The hat: a dome of green crochet over the head, tipped up to the right.
  const hatCx = 282
  const hatCy = 574
  const hatTilt = -9
  // Left, over the top, to the right.
  const hatPts = Array.from({ length: 17 }, (_, i) => {
    const t = Math.PI + (i / 16) * Math.PI
    const k = i === 0 || i === 16 ? 1 : 1 + wobble(rand) * 0.015
    return [Math.cos(t) * 150 * k, Math.sin(t) * 150 * k + 8] as [
      number,
      number,
    ]
  })
  const rot = (x: number, y: number): [number, number] => {
    const t = (hatTilt * Math.PI) / 180
    return [
      hatCx + x * Math.cos(t) - y * Math.sin(t),
      hatCy + x * Math.sin(t) + y * Math.cos(t),
    ]
  }
  const dome = hatPts.map(([x, y]) => rot(x, y))
  // Close it along the brim, which bows toward us.
  const brim: Array<[number, number]> = [
    rot(150, 8),
    rot(75, 34),
    rot(0, 42),
    rot(-75, 34),
    rot(-150, 8),
  ]
  const hatPath = blob([...dome, ...brim.slice(1, -1)])
  const stitches = crochet(rand, hatCx, hatCy + 10, 150, 152, hatTilt, {
    light: '#b7e070',
    mid: '#8cc243',
    dark: '#679f2c',
    deep: '#4a7d1f',
  })
  // The ribbed band along the brim.
  const brimLine = curve(
    Array.from({ length: 21 }, (_, i) => {
      const u = -1 + (i / 20) * 2
      return rot(u * 146, 8 + 32 * (1 - u * u))
    }),
  )
  const band = new Strokes()
  for (let i = 0; i <= 44; i++) {
    const u = -1 + (i / 44) * 2
    const [x, y] = rot(u * 146, 14 + 32 * (1 - u * u))
    const [x2, y2] = rot(u * 145, 2 + 30 * (1 - u * u))
    band.add(
      i % 2 ? '#5f962a' : '#6fa833',
      3,
      `M${n(x)} ${n(y)}L${n((x + x2) / 2)} ${n((y + y2) / 2)}`,
    )
  }

  // Frog eyes: crochet balls with white felt and black pupils.
  const frogEye = (cx: number, cy: number, look: number) => {
    const balls = crochet(rand, cx, cy + 30, 50, 58, 0, {
      light: '#b2dc6a',
      mid: '#88bf40',
      dark: '#62992a',
      deep: '#467a1d',
    })
    return (
      `<circle cx="${cx}" cy="${cy}" r="50" fill="url(#ball)"/>` +
      `<g clip-path="url(#clip${cx})">${balls.toString()}</g>` +
      `<ellipse cx="${cx + 2}" cy="${cy + 4}" rx="35" ry="33" fill="#3d6a18" opacity=".5" filter="url(#near)"/>` +
      `<ellipse cx="${cx}" cy="${cy + 2}" rx="34" ry="32" fill="url(#felt)"/>` +
      `<circle cx="${cx + look}" cy="${cy + 4}" r="17" fill="#141210"/>` +
      `<circle cx="${cx + look - 5}" cy="${cy - 2}" r="5" fill="#ffffff" opacity=".9"/>` +
      `<circle cx="${cx + look + 6}" cy="${cy + 10}" r="2" fill="#ffffff" opacity=".5"/>`
    )
  }
  const clips =
    `<clipPath id="clip188"><circle cx="188" cy="426" r="50"/></clipPath>` +
    `<clipPath id="clip364"><circle cx="364" cy="392" r="50"/></clipPath>` +
    `<clipPath id="hatClip"><path d="${hatPath}"/></clipPath>`

  const duck =
    // Shadow where the duckling meets the sheet.
    `<ellipse cx="420" cy="870" rx="230" ry="40" fill="#8f8a80" opacity=".45" filter="url(#wide)"/>` +
    `<ellipse cx="${body.cx}" cy="${body.cy}" rx="${body.rx}" ry="${body.ry}" fill="url(#duckBody)"/>` +
    bodyFluff +
    // Its belly in shade, and a wing.
    `<ellipse cx="450" cy="840" rx="160" ry="40" fill="#c8973e" opacity=".35" filter="url(#wide)"/>` +
    `<path d="M440 700C500 690 560 720 590 780C540 790 480 770 440 740Z" fill="#e3b553" opacity=".55" filter="url(#soft)"/>` +
    `<ellipse cx="${head.cx}" cy="${head.cy}" rx="${head.rx}" ry="${head.ry}" fill="url(#duckHead)"/>` +
    `<path d="M436 600C450 650 446 720 420 776" stroke="#c89a40" stroke-width="22" fill="none" opacity=".45" filter="url(#u8)"/>` +
    headFluff +
    // Shade under the hat brim.
    `<path d="M160 596C240 640 360 620 432 560L432 590C360 660 240 672 160 628Z" fill="#b98a35" opacity=".45" filter="url(#soft)"/>` +
    eyes +
    bill +
    fluff(
      rand,
      { cx: 298, cy: 676, rx: 74, ry: 12 },
      {
        inner: 0,
        rim: 160,
        len: [5, 9],
        width: [1, 1.8],
        down: 0.6,
        color: (x, y) => tone(x, y, false, head),
        rimOpacity: 0.9,
      },
    )

  const hat =
    `<ellipse cx="${hatCx + 10}" cy="${hatCy + 30}" rx="150" ry="24" fill="#6b5a30" opacity=".35" filter="url(#soft)"/>` +
    `<path d="${hatPath}" fill="url(#hat)"/>` +
    `<g clip-path="url(#hatClip)">${stitches.toString()}</g>` +
    `<path d="${brimLine}" stroke="#4f8722" stroke-width="18" fill="none" stroke-linecap="round"/>` +
    `<path d="${brimLine}" stroke="#74ad38" stroke-width="12" fill="none" stroke-linecap="round"/>` +
    band +
    frogEye(188, 426, -4) +
    frogEye(364, 392, -2)

  const out =
    back +
    floor +
    `<g filter="url(#paint)">${duck}</g>` +
    wall +
    `<g filter="url(#paint)">${hat}</g>` +
    `<rect width="${W}" height="${H}" fill="url(#warm)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `<rect width="${W}" height="${H}" fill="#ffd7a8" opacity=".06"/>` +
    paintOver(W, H, 0.24, 0.04)

  return svg(W, H, defs + clips, out)
}

export const ALL = { duckling, 'frog-hat-duckling': frogHatDuckling }
