// Flower fields: white daisies, pink and white daisies, blue flowers.
import {
  between,
  blade,
  blur,
  blob,
  n,
  noise2,
  paintDefs,
  paintOver,
  pick,
  petal,
  rng,
  scatter,
  svg,
  wobble,
} from './lib.ts'
import type { Rng } from './lib.ts'

/** A linear gradient along a petal, from its base (first) to its tip. */
export function petalGradient(
  id: string,
  stops: ReadonlyArray<[number, string]>,
) {
  return (
    `<linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0">` +
    stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('') +
    `</linearGradient>`
  )
}

/** A ring of petals around (0, 0), `count` of them, about `len` long. */
export function ring(
  rand: Rng,
  count: number,
  len: number,
  w: number,
  fill: string,
  stroke: string,
  turn = 0,
  strokeWidth = 0.5,
) {
  let d = ''
  for (let i = 0; i < count; i++) {
    const a = turn + (360 / count) * i + wobble(rand) * 7
    const l = len * (1 + wobble(rand) * 0.14)
    const pw = w * (1 + wobble(rand) * 0.18)
    d += `<path d="${petal(l, pw, 0.86)}" transform="rotate(${n(a)})"/>`
  }
  return `<g fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}">${d}</g>`
}

/** Leafy ground: many small leaves. */
export function leaves(
  rand: Rng,
  box: [number, number, number, number],
  colors: ReadonlyArray<string>,
  count: number,
  size: [number, number],
  thin: [number, number] = [0.18, 0.35],
) {
  const [x0, y0, x1, y1] = box
  let out = ''
  for (let i = 0; i < count; i++) {
    const x = between(rand, x0, x1)
    const y = between(rand, y0, y1)
    const len = between(rand, size[0], size[1])
    out += `<path d="${petal(len, len * between(rand, thin[0], thin[1]))}" transform="translate(${n(x)} ${n(y)}) rotate(${n(rand() * 360)})" fill="${pick(rand, colors)}"/>`
  }
  return out
}

/** Grass blades over a box. */
export function grass(
  rand: Rng,
  box: [number, number, number, number],
  colors: ReadonlyArray<string>,
  count: number,
  len: [number, number],
  width: [number, number],
  lean = 0,
  spread = 35,
) {
  const [x0, y0, x1, y1] = box
  let out = ''
  for (let i = 0; i < count; i++) {
    const x = between(rand, x0, x1)
    const y = between(rand, y0, y1)
    const l = between(rand, len[0], len[1])
    out += `<path d="${blade(x, y, l, lean + wobble(rand) * spread, wobble(rand) * l * 0.25, between(rand, width[0], width[1]))}" fill="${pick(rand, colors)}"/>`
  }
  return out
}

type Kind = {
  /** Petal ring ids to choose from. */
  rings: ReadonlyArray<string>
  /** The middle of the flower, drawn at radius 30. */
  middle: string
}

type Field = {
  rand: Rng
  w: number
  h: number
  /** The smallest gap between flowers at (x, y), or 0 for none there. */
  gap: (x: number, y: number) => number
  size: (x: number, y: number) => number
  kind: (x: number, y: number) => Kind
  /** How many flowers face sideways, 0 to 1. */
  sideways: number
  skip?: (x: number, y: number) => boolean
  tries?: number
  shadow?: string
}

/** Flowers spread over the picture: shadows, then blooms. */
export function field(f: Field) {
  const { rand } = f
  const points = scatter(
    rand,
    [-30, -30, f.w + 30, f.h + 30],
    f.gap,
    f.tries ?? 9000,
  )
    .filter(([x, y]) => !f.skip?.(x, y))
    .sort((a, b) => a[1] - b[1])
  let shadows = ''
  let blooms = ''
  for (const [x, y] of points) {
    const s = f.size(x, y)
    const tilt =
      rand() < f.sideways ? between(rand, 0.35, 0.65) : between(rand, 0.7, 1)
    const turn = rand() * 180
    const k = f.kind(x, y)
    shadows += `<ellipse cx="${n(x + 3)}" cy="${n(y + 5)}" rx="${n(31 * s)}" ry="${n(31 * s * tilt)}" transform="rotate(${n(turn)} ${n(x)} ${n(y)})"/>`
    blooms +=
      `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)}) scale(${n(s, 2)} ${n(s * tilt, 2)})">` +
      `<use href="#${pick(rand, k.rings)}" transform="rotate(${n(rand() * 360)})"/>` +
      k.middle +
      `</g>`
  }
  return { points, shadows, blooms }
}

export function whiteDaisies() {
  const W = 750
  const H = 925
  const rand = rng(11)
  const density = noise2(5, 130)
  const light = noise2(9, 220)

  let defs =
    paintDefs(3, 4) +
    blur('soft', 0.8) +
    blur('shadow', 4) +
    petalGradient('sun', [
      [0, '#8e78bf'],
      [0.25, '#ddd2ef'],
      [0.65, '#fbf6f2'],
      [1, '#fffaf2'],
    ]) +
    petalGradient('sunBack', [
      [0, '#76649f'],
      [0.3, '#c9bcdc'],
      [1, '#efe6ea'],
    ]) +
    petalGradient('shade', [
      [0, '#6e5c98'],
      [0.25, '#c4bcd6'],
      [0.65, '#e6e2ea'],
      [1, '#f0ece9'],
    ]) +
    petalGradient('shadeBack', [
      [0, '#5d4f85'],
      [0.3, '#aea6c0'],
      [1, '#d2ccd8'],
    ]) +
    petalGradient('yellow', [
      [0, '#d9890f'],
      [0.35, '#f4c021'],
      [1, '#ffe35a'],
    ]) +
    petalGradient('yellowBack', [
      [0, '#b8700c'],
      [0.4, '#dca21a'],
      [1, '#efc53e'],
    ]) +
    `<radialGradient id="eye" cx=".42" cy=".4"><stop offset="0" stop-color="#4a3a72"/>` +
    `<stop offset=".6" stop-color="#2e2350"/><stop offset="1" stop-color="#5d4688"/></radialGradient>` +
    `<radialGradient id="eyeY" cx=".42" cy=".4"><stop offset="0" stop-color="#8a4a18"/>` +
    `<stop offset=".6" stop-color="#5a2a0c"/><stop offset="1" stop-color="#9a5a1c"/></radialGradient>` +
    `<radialGradient id="glow" cx=".8" cy=".05" r=".95">` +
    `<stop offset="0" stop-color="#ffd8b5" stop-opacity=".42"/>` +
    `<stop offset=".55" stop-color="#ffd8b5" stop-opacity=".1"/>` +
    `<stop offset="1" stop-color="#ffd8b5" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vig" cx=".5" cy=".5" r=".75">` +
    `<stop offset=".55" stop-color="#0d1a0b" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="#0d1a0b" stop-opacity=".5"/></radialGradient>`

  const ringSet = (
    name: string,
    front: string,
    back: string,
    edge: string,
    k: number,
  ) => {
    const ids: Array<string> = []
    for (let i = 0; i < k; i++) {
      const count = 12 + Math.floor(rand() * 5)
      const id = `${name}${i}`
      ids.push(id)
      defs +=
        `<g id="${id}">` +
        ring(rand, count, 29, 10.5, `url(#${back})`, edge, 180 / count) +
        ring(rand, count, 31, 11.5, `url(#${front})`, edge) +
        `</g>`
    }
    return ids
  }
  const sunRings = ringSet('s', 'sun', 'sunBack', '#b3a6c4', 5)
  const shadeRings = ringSet('d', 'shade', 'shadeBack', '#8c80a3', 4)
  // The yellow daisy's ring, y0, placed by hand below.
  ringSet('y', 'yellow', 'yellowBack', '#c98d12', 1)

  const middle = (eye: string, dots: string) =>
    `<circle r="10" fill="${dots}" stroke="#efe6ff" stroke-width="2.4" stroke-dasharray="1.2 1.5" opacity=".9"/>` +
    `<circle r="7.2" fill="url(#${eye})"/>` +
    `<circle cx="-2" cy="-2.2" r="2.2" fill="#ffffff" opacity=".18"/>`

  const yellowAt: [number, number] = [W * 0.49, H * 0.565]
  const { shadows, blooms } = field({
    rand,
    w: W,
    h: H,
    gap: (x, y) => {
      const d = density(x, y)
      return d < 0.22 ? 0 : 60 - d * 20
    },
    size: (_, y) => between(rand, 1.15, 1.7) * (0.92 + (y / H) * 0.16),
    kind: (x, y) => ({
      rings: light(x, y) > 0.45 ? sunRings : shadeRings,
      middle: middle('eye', '#b9a3e6'),
    }),
    sideways: 0.14,
    skip: (x, y) => Math.hypot(x - yellowAt[0], y - yellowAt[1]) < 70,
  })
  const yellowBloom = `<g transform="translate(${n(yellowAt[0])} ${n(yellowAt[1])}) rotate(12) scale(1.6 1.52)"><use href="#y0"/>${middle('eyeY', '#e2a04a')}</g>`

  // Dry buds and seed heads between the flowers.
  let buds = ''
  for (let i = 0; i < 60; i++) {
    buds += `<circle cx="${n(between(rand, 0, W))}" cy="${n(between(rand, 0, H))}" r="${n(between(rand, 3, 6))}" fill="${pick(rand, ['#6b5435', '#7d6a45', '#5a4a33', '#8c7a55'])}" stroke="#b5a17a" stroke-width="1.2" stroke-dasharray="1 1.4"/>`
  }

  const box: [number, number, number, number] = [-20, -20, W + 20, H + 20]
  const ground =
    `<rect width="${W}" height="${H}" fill="#1f331b"/>` +
    `<g filter="url(#soft)">${leaves(rand, box, ['#1a2c17', '#24391f', '#2c4626'], 700, [18, 40])}</g>` +
    leaves(
      rand,
      box,
      ['#2f4b28', '#3a5a30', '#466b39', '#557a43', '#2a4224'],
      1100,
      [12, 30],
    ) +
    grass(
      rand,
      box,
      ['#4d7a3c', '#5e8a47', '#3e6633', '#6f9650', '#83a85c'],
      420,
      [14, 36],
      [1.6, 3.4],
      0,
      60,
    )

  const body =
    `<g filter="url(#paint)">` +
    ground +
    `<g opacity=".85">${buds}</g>` +
    `<g filter="url(#shadow)" fill="#091207" opacity=".6">${shadows}</g>` +
    blooms +
    yellowBloom +
    `</g>` +
    `<rect width="${W}" height="${H}" fill="url(#glow)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `<rect width="${W}" height="${H}" fill="#ffd7a8" opacity=".07"/>` +
    paintOver(W, H, 0.35, 0.08)

  return svg(W, H, defs, body)
}

export function pinkDaisies() {
  const W = 1125
  const H = 2000
  const rand = rng(21)
  const density = noise2(8, 230)
  const pinkness = noise2(13, 160)
  const light = noise2(17, 300)

  // The stone ledge on the right: its top face and the side below it.
  const top: Array<[number, number]> = [
    [905, 752],
    [1010, 735],
    [1135, 742],
    [1135, 1130],
    [1060, 1150],
    [960, 1118],
    [915, 1010],
  ]
  const side: Array<[number, number]> = [
    [990, 1125],
    [1060, 1150],
    [1135, 1130],
    [1135, 1900],
    [1100, 1880],
    [1075, 1500],
    [1030, 1250],
  ]
  const onStone = (x: number, y: number) =>
    (x > 960 && y > 800 && y < 1100) || (x > 1090 && y > 1180 && y < 1860)

  let defs =
    paintDefs(5, 5) +
    blur('soft', 1.2) +
    blur('shadow', 5) +
    blur('stoneSoft', 2) +
    petalGradient('white', [
      [0, '#e9d9b8'],
      [0.22, '#fbf6ec'],
      [1, '#fffdf8'],
    ]) +
    petalGradient('whiteBack', [
      [0, '#c9b896'],
      [0.3, '#e7e0d3'],
      [1, '#f2ede4'],
    ]) +
    petalGradient('whiteShade', [
      [0, '#b7a98f'],
      [0.3, '#d6d1cb'],
      [1, '#e4e0dc'],
    ]) +
    petalGradient('pink', [
      [0, '#b2134f'],
      [0.35, '#e0457e'],
      [1, '#f58fb1'],
    ]) +
    petalGradient('pinkBack', [
      [0, '#901040'],
      [0.4, '#c63a6c'],
      [1, '#e27aa0'],
    ]) +
    petalGradient('blush', [
      [0, '#d24a78'],
      [0.4, '#f2a3bd'],
      [1, '#fde3ea'],
    ]) +
    petalGradient('blushBack', [
      [0, '#b23a63'],
      [0.4, '#de8fa9'],
      [1, '#f1cfd9'],
    ]) +
    `<radialGradient id="gold" cx=".4" cy=".38"><stop offset="0" stop-color="#ffd24a"/>` +
    `<stop offset=".55" stop-color="#f2a51c"/><stop offset="1" stop-color="#c8700f"/></radialGradient>` +
    `<linearGradient id="stoneTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#dedad2"/>` +
    `<stop offset="1" stop-color="#9a9b97"/></linearGradient>` +
    `<linearGradient id="stoneSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6f716e"/>` +
    `<stop offset="1" stop-color="#a3a4a0"/></linearGradient>` +
    `<radialGradient id="sun" cx=".85" cy=".02" r="1"><stop offset="0" stop-color="#fff0c8" stop-opacity=".45"/>` +
    `<stop offset=".5" stop-color="#ffe2b0" stop-opacity=".12"/><stop offset="1" stop-color="#ffe2b0" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vig" cx=".45" cy=".45" r=".8"><stop offset=".55" stop-color="#0c1a0a" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="#0c1a0a" stop-opacity=".5"/></radialGradient>`

  const ringSet = (
    name: string,
    front: string,
    back: string,
    edge: string,
    k: number,
  ) => {
    const ids: Array<string> = []
    for (let i = 0; i < k; i++) {
      const count = 15 + Math.floor(rand() * 6)
      const id = `${name}${i}`
      ids.push(id)
      defs +=
        `<g id="${id}">` +
        ring(rand, count, 29, 7.5, `url(#${back})`, edge, 180 / count, 0.4) +
        ring(rand, count, 31, 8.2, `url(#${front})`, edge, 0, 0.4) +
        `</g>`
    }
    return ids
  }
  const white = ringSet('w', 'white', 'whiteBack', '#c9bfae', 5)
  const shaded = ringSet('h', 'whiteShade', 'whiteBack', '#a99f90', 3)
  const pink = ringSet('p', 'pink', 'pinkBack', '#9c1846', 3)
  const blush = ringSet('b', 'blush', 'blushBack', '#c0577a', 3)
  const middle =
    `<circle r="10.5" fill="url(#gold)"/>` +
    `<circle r="9.5" fill="none" stroke="#ffe08a" stroke-width="1.6" stroke-dasharray="1 1.4" opacity=".8"/>` +
    `<circle cx="-2.5" cy="-2.8" r="3.2" fill="#fff6c8" opacity=".35"/>`

  const { shadows, blooms } = field({
    rand,
    w: W,
    h: H,
    gap: (x, y) => {
      const d = density(x, y)
      if (onStone(x, y)) return 0
      return d < 0.26 ? 0 : 84 - d * 30
    },
    size: () => between(rand, 1.15, 1.7),
    kind: (x, y) => {
      const p = pinkness(x, y) + wobble(rand) * 0.12
      if (p > 0.74) return { rings: pink, middle }
      if (p > 0.67) return { rings: blush, middle }
      return { rings: light(x, y) > 0.4 ? white : shaded, middle }
    },
    sideways: 0.18,
    tries: 16000,
  })

  // Stems and fine, feathery leaves.
  const box: [number, number, number, number] = [-20, -20, W + 20, H + 20]
  const ground =
    `<rect width="${W}" height="${H}" fill="#132010"/>` +
    `<g filter="url(#soft)">${leaves(rand, box, ['#152412', '#1f331a', '#284022'], 900, [26, 60], [0.1, 0.2])}</g>` +
    leaves(
      rand,
      box,
      ['#2a4523', '#365a2d', '#447038', '#1a2c16', '#53803f'],
      2200,
      [16, 34],
      [0.12, 0.22],
    ) +
    grass(
      rand,
      box,
      ['#20361b', '#2a4523', '#35552c', '#1e3219', '#40633a'],
      2000,
      [30, 80],
      [1.4, 3],
      0,
      70,
    ) +
    grass(rand, box, ['#4f7a3e', '#5f8a48'], 260, [20, 55], [1, 2], 0, 70)

  // Concrete: speckles and a few cracks.
  let speckles = ''
  for (let i = 0; i < 260; i++) {
    const x = between(rand, 905, 1125)
    const y = between(rand, 740, 2000)
    speckles += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(between(rand, 0.8, 2.6))}" fill="${pick(rand, ['#7d7f7c', '#9a9b97', '#c7c6c0', '#6b6d6a'])}"/>`
  }
  const stone =
    `<g filter="url(#paintSoft)">` +
    `<path d="${blob(side)}" fill="url(#stoneSide)"/>` +
    `<path d="${blob(top)}" fill="none" stroke="#0c160a" stroke-width="14" opacity=".55" filter="url(#shadow)"/>` +
    `<path d="${blob(top)}" fill="url(#stoneTop)"/>` +
    `<path d="M930 1030Q990 1110 1080 1140" stroke="#7a7b78" stroke-width="5" fill="none" opacity=".6" filter="url(#stoneSoft)"/>` +
    `<g opacity=".7">${speckles}</g>` +
    `</g>`

  const body =
    `<g filter="url(#paint)">` +
    ground +
    stone +
    // Leaves spilling over the stone's edge.
    grass(
      rand,
      [900, 760, 990, 1150],
      ['#2c4a25', '#3a5e30', '#4a7339'],
      120,
      [30, 70],
      [1.4, 3],
      30,
      50,
    ) +
    grass(
      rand,
      [1020, 1150, 1100, 2000],
      ['#2c4a25', '#3a5e30', '#4a7339'],
      160,
      [30, 70],
      [1.4, 3],
      20,
      50,
    ) +
    `<g filter="url(#shadow)" fill="#081106" opacity=".6">${shadows}</g>` +
    blooms +
    `</g>` +
    `<rect width="${W}" height="${H}" fill="url(#sun)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `<rect width="${W}" height="${H}" fill="#ffd7a8" opacity=".06"/>` +
    paintOver(W, H, 0.3, 0.06)

  return svg(W, H, defs, body)
}

export function blueFlowers() {
  const W = 735
  const H = 1213
  const rand = rng(31)
  const density = noise2(4, 110)
  const light = noise2(6, 200)

  let defs =
    paintDefs(7, 3) +
    blur('soft', 1) +
    blur('shadow', 3) +
    petalGradient('sky', [
      [0, '#f7f9ff'],
      [0.25, '#dce8fb'],
      [0.55, '#9cbff2'],
      [1, '#77a5e8'],
    ]) +
    petalGradient('skyBack', [
      [0, '#e4ecfa'],
      [0.35, '#a9c4ee'],
      [1, '#5f8fd8'],
    ]) +
    petalGradient('deep', [
      [0, '#e9f0fc'],
      [0.25, '#b9d0f4'],
      [0.6, '#7aa3e6'],
      [1, '#5584d6'],
    ]) +
    petalGradient('deepBack', [
      [0, '#cddcf4'],
      [0.35, '#86a8e0'],
      [1, '#4673c4'],
    ]) +
    petalGradient('pale', [
      [0, '#ffffff'],
      [0.25, '#e6effc'],
      [0.6, '#aecbf3'],
      [1, '#8fb7ef'],
    ]) +
    `<radialGradient id="glare" cx=".7" cy=".05" r="1"><stop offset="0" stop-color="#fffbe8" stop-opacity=".35"/>` +
    `<stop offset=".6" stop-color="#fffbe8" stop-opacity=".05"/><stop offset="1" stop-color="#fffbe8" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vig" cx=".5" cy=".5" r=".78"><stop offset=".6" stop-color="#0d1d16" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="#0d1d16" stop-opacity=".4"/></radialGradient>`

  // The white middle with its dark speckles, ready to reuse.
  let speck = ''
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + wobble(rand) * 0.2
    const r = between(rand, 6, 10)
    speck += `<circle cx="${n(Math.cos(a) * r)}" cy="${n(Math.sin(a) * r)}" r="${n(between(rand, 0.9, 1.6))}"/>`
  }
  defs +=
    `<g id="mid"><circle r="7" fill="#fbfdff"/><g fill="#2c3550" opacity=".8">${speck}</g>` +
    `<circle r="3" fill="#e8ecd2"/><circle r="1.6" fill="#9aa07a"/></g>`

  const ringSet = (
    name: string,
    front: string,
    back: string,
    edge: string,
    k: number,
  ) => {
    const ids: Array<string> = []
    for (let i = 0; i < k; i++) {
      const id = `${name}${i}`
      ids.push(id)
      defs +=
        `<g id="${id}">` +
        ring(rand, 5, 27, 22, `url(#${back})`, edge, 36, 0.5) +
        ring(rand, 5, 30, 26, `url(#${front})`, edge, 0, 0.6) +
        // Fine veins.
        `<g stroke="#4d78c4" stroke-width=".7" opacity=".35" fill="none">` +
        [0, 72, 144, 216, 288]
          .map(
            (a) =>
              `<path d="M0 -6Q2 -16 0 -25" transform="rotate(${a + wobble(rand) * 5})"/>`,
          )
          .join('') +
        `</g></g>`
    }
    return ids
  }
  const sky = ringSet('k', 'sky', 'skyBack', '#7d9fd8', 5)
  const deep = ringSet('e', 'deep', 'deepBack', '#5d84c9', 4)
  const pale = ringSet('a', 'pale', 'skyBack', '#9ab6e4', 2)
  const middle = `<use href="#mid"/>`

  const { shadows, blooms } = field({
    rand,
    w: W,
    h: H,
    gap: (x, y) => {
      const d = density(x, y)
      return d < 0.2 ? 0 : 34 - d * 10
    },
    size: (_, y) => between(rand, 0.52, 0.78) * (0.9 + (y / H) * 0.2),
    kind: (x, y) => {
      const l = light(x, y) + wobble(rand) * 0.15
      return { rings: l > 0.72 ? pale : l > 0.4 ? sky : deep, middle }
    },
    sideways: 0.22,
    tries: 26000,
  })

  const box: [number, number, number, number] = [-20, -20, W + 20, H + 20]
  const ground =
    `<rect width="${W}" height="${H}" fill="#24402a"/>` +
    `<g filter="url(#soft)">${leaves(rand, box, ['#18291a', '#22392a', '#2b4630'], 900, [14, 30])}</g>` +
    leaves(
      rand,
      box,
      ['#467a40', '#568c4b', '#69a05a', '#36613a', '#7cae63'],
      3200,
      [9, 20],
      [0.3, 0.5],
    ) +
    grass(
      rand,
      box,
      ['#5e8f50', '#79a663', '#4a7a42'],
      300,
      [10, 22],
      [1, 2],
      0,
      80,
    )

  const body =
    `<g filter="url(#paint)">` +
    ground +
    `<g filter="url(#shadow)" fill="#0b170c" opacity=".5">${shadows}</g>` +
    blooms +
    `</g>` +
    `<rect width="${W}" height="${H}" fill="url(#glare)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `<rect width="${W}" height="${H}" fill="#ffd7a8" opacity=".05"/>` +
    paintOver(W, H, 0.3, 0.06)

  return svg(W, H, defs, body)
}

export const ALL = {
  'white-daisies': whiteDaisies,
  'pink-daisies': pinkDaisies,
  'blue-flowers': blueFlowers,
}
