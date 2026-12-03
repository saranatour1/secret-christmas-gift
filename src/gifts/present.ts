// The present, drawn on a canvas in a three-quarter view: a box wrapped in
// blue gingham with a satin ribbon and bow. Box space has x to the right, y up
// from the table, and z away from the viewer; `pt` puts a point of it on the
// canvas.

/** How long the opening plays, in milliseconds. */
export const OPEN_MS = 1300

/** The canvas's drawing size. It's scaled to the size it's shown at. */
const SIZE = 240
const DEPTH: Vec = [0.42, -0.28]
const ORIGIN: Vec = [42, 214]
const EX: Vec = [1, 0]
const DOWN: Vec = [0, 1]
const EZ = DEPTH

type Vec = [number, number]
type Ctx = CanvasRenderingContext2D

function pt(x: number, y: number, z: number): Vec {
  return [ORIGIN[0] + x + z * DEPTH[0], ORIGIN[1] - y + z * DEPTH[1]]
}

function rgbOf(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** `a` moved toward `b` by `t`, as a CSS color. Both are #rrggbb. */
function mix(a: string, b: string, t: number) {
  const B = rgbOf(b)
  const rgb = rgbOf(a).map((c, i) => Math.round(c + (B[i] - c) * t))
  return `rgb(${rgb.join(',')})`
}

/**
 * Paints one flat side of a box: `o` is its top-left corner on the canvas, `u`
 * and `v` its edge directions, `w` × `h` its true size. `paint` draws in true
 * units, so patterns foreshorten with the side.
 */
function face(
  ctx: Ctx,
  o: Vec,
  u: Vec,
  v: Vec,
  w: number,
  h: number,
  paint: (w: number, h: number) => void,
) {
  ctx.save()
  ctx.transform(u[0], u[1], v[0], v[1], o[0], o[1])
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  ctx.clip()
  paint(w, h)
  ctx.restore()
}

function gingham(ctx: Ctx, w: number, h: number) {
  ctx.fillStyle = '#f4f1ea'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(43,95,217,0.62)'
  for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 8, h)
  for (let y = 0; y < h; y += 16) ctx.fillRect(0, y, w, 8)
}

/** A satin ribbon band: dark edges and a sheen just off centre. */
function band(
  ctx: Ctx,
  color: string,
  vertical: boolean,
  at: number,
  width: number,
  length: number,
) {
  const a = at - width / 2
  const g = vertical
    ? ctx.createLinearGradient(a, 0, a + width, 0)
    : ctx.createLinearGradient(0, a, 0, a + width)
  g.addColorStop(0, mix(color, '#000000', 0.3))
  g.addColorStop(0.15, color)
  g.addColorStop(0.42, mix(color, '#ffffff', 0.34))
  g.addColorStop(0.58, mix(color, '#ffffff', 0.12))
  g.addColorStop(0.85, color)
  g.addColorStop(1, mix(color, '#000000', 0.34))
  ctx.fillStyle = g
  if (vertical) ctx.fillRect(a, 0, width, length)
  else ctx.fillRect(0, a, length, width)
}

function wash(
  ctx: Ctx,
  w: number,
  h: number,
  from: Vec,
  to: Vec,
  stops: Array<[number, string]>,
) {
  const g = ctx.createLinearGradient(from[0], from[1], to[0], to[1])
  for (const [t, c] of stops) g.addColorStop(t, c)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
}

function edge(ctx: Ctx, a: Vec, b: Vec, color: string, width: number) {
  ctx.beginPath()
  ctx.moveTo(a[0], a[1])
  ctx.lineTo(b[0], b[1])
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

function drawBow(ctx: Ctx, x: number, y: number, color: string) {
  const dark = mix(color, '#000000', 0.35)
  const light = mix(color, '#ffffff', 0.3)

  // The bow's soft shadow on the lid.
  ctx.save()
  ctx.translate(x + 8, y + 7)
  ctx.scale(1, 0.32)
  const shadow = ctx.createRadialGradient(0, 0, 4, 0, 0, 60)
  shadow.addColorStop(0, 'rgba(12,31,99,0.32)')
  shadow.addColorStop(1, 'rgba(12,31,99,0)')
  ctx.fillStyle = shadow
  ctx.beginPath()
  ctx.arc(0, 0, 60, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // Tails with notched ends.
  for (const [dir, len] of [
    [1, 1],
    [-1, 0.86],
  ]) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(dir, len)
    ctx.beginPath()
    ctx.moveTo(-3, 2)
    ctx.bezierCurveTo(-8, 16, -16, 30, -26, 46)
    ctx.lineTo(-16, 41)
    ctx.lineTo(-10, 50)
    ctx.bezierCurveTo(-4, 34, 2, 18, 7, 4)
    ctx.closePath()
    const g = ctx.createLinearGradient(-26, 0, 7, 0)
    g.addColorStop(0, dark)
    g.addColorStop(0.5, color)
    g.addColorStop(1, mix(color, '#000000', 0.2))
    ctx.fillStyle = g
    ctx.fill()
    ctx.restore()
  }

  // Loops: satin outside, the darker inside of each loop, a line of sheen.
  for (const dir of [1, -1]) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(dir, 1)
    ctx.beginPath()
    ctx.moveTo(-2, 0)
    ctx.bezierCurveTo(-14, -36, -60, -46, -62, -16)
    ctx.bezierCurveTo(-63, 2, -32, 8, -2, 3)
    ctx.closePath()
    const outside = ctx.createLinearGradient(-62, -36, -2, 2)
    outside.addColorStop(0, light)
    outside.addColorStop(0.45, color)
    outside.addColorStop(1, dark)
    ctx.fillStyle = outside
    ctx.fill()
    if (dir < 0) {
      ctx.fillStyle = 'rgba(60,15,30,0.14)'
      ctx.fill()
    }
    ctx.beginPath()
    ctx.moveTo(-8, -3)
    ctx.bezierCurveTo(-20, -26, -48, -32, -51, -15)
    ctx.bezierCurveTo(-52, -6, -32, -2, -8, -3)
    ctx.closePath()
    const inside = ctx.createLinearGradient(-50, -20, -8, -3)
    inside.addColorStop(0, mix(color, '#000000', 0.48))
    inside.addColorStop(1, mix(color, '#000000', 0.26))
    ctx.fillStyle = inside
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(-12, -15)
    ctx.bezierCurveTo(-22, -33, -50, -41, -57, -23)
    ctx.strokeStyle =
      dir > 0 ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.3)'
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.stroke()
    ctx.restore()
  }

  // The knot.
  ctx.beginPath()
  ctx.roundRect(x - 10, y - 10, 20, 18, 6)
  const knot = ctx.createLinearGradient(0, y - 10, 0, y + 8)
  knot.addColorStop(0, light)
  knot.addColorStop(0.5, color)
  knot.addColorStop(1, dark)
  ctx.fillStyle = knot
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(x - 4, y - 8)
  ctx.quadraticCurveTo(x - 1, y - 1, x - 3, y + 6)
  ctx.strokeStyle = 'rgba(60,15,30,0.3)'
  ctx.lineWidth = 1.2
  ctx.stroke()
}

/**
 * Draws the present on `canvas` at `t` milliseconds into the opening: 0 is
 * closed and still. The box wiggles, then the lid lifts away and light glows
 * from inside. `ribbon` is a #rrggbb color.
 */
export function drawPresent(canvas: HTMLCanvasElement, ribbon: string, t = 0) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  // Drawn at the size it's shown, so it's sharp at any size.
  const scale = ((canvas.clientWidth || SIZE) / SIZE) * dpr
  const px = Math.round(SIZE * scale)
  if (canvas.width !== px) {
    canvas.width = px
    canvas.height = px
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, SIZE, SIZE)

  const wiggle =
    t > 0 && t < 820
      ? Math.sin((t / 820) * Math.PI * 4) * (1 - t / 820) * 0.08
      : 0
  const lift = t > 740 ? Math.min(1, (t - 740) / 520) : 0

  // The shadow on the table.
  ctx.save()
  ctx.translate(122, 207)
  ctx.scale(1, 0.24)
  const floor = ctx.createRadialGradient(0, 0, 10, 0, 0, 100)
  floor.addColorStop(0, 'rgba(20,8,2,0.55)')
  floor.addColorStop(1, 'rgba(20,8,2,0)')
  ctx.fillStyle = floor
  ctx.beginPath()
  ctx.arc(0, 0, 100, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  const pivot = pt(60, 0, 40)
  ctx.save()
  ctx.translate(pivot[0], pivot[1])
  ctx.rotate(wiggle)
  ctx.translate(-pivot[0], -pivot[1])

  const lidShadow = 0.34 * (1 - lift)
  const lidShade: Array<[number, string]> = [
    [0, `rgba(12,20,40,${lidShadow})`],
    [1, 'rgba(12,20,40,0)'],
  ]

  // The box: front, right side, then its open top, which shows once the lid lifts.
  face(ctx, pt(0, 86, 0), EX, DOWN, 120, 86, (w, h) => {
    gingham(ctx, w, h)
    band(ctx, ribbon, true, 60, 20, h)
    wash(
      ctx,
      w,
      h,
      [0, 0],
      [w, h],
      [
        [0, 'rgba(255,255,255,0.10)'],
        [1, 'rgba(12,31,99,0.14)'],
      ],
    )
    wash(ctx, w, h, [0, 6], [0, 24], lidShade)
  })
  face(ctx, pt(120, 86, 0), EZ, DOWN, 80, 86, (w, h) => {
    gingham(ctx, w, h)
    ctx.fillStyle = 'rgba(12,31,99,0.22)'
    ctx.fillRect(0, 0, w, h)
    band(ctx, mix(ribbon, '#000000', 0.14), true, 40, 20, h)
    wash(
      ctx,
      w,
      h,
      [0, 0],
      [w, 0],
      [
        [0, 'rgba(12,20,40,0.06)'],
        [1, 'rgba(12,20,40,0.26)'],
      ],
    )
    wash(ctx, w, h, [0, 6], [0, 24], lidShade)
  })
  edge(ctx, pt(120, 0, 0), pt(120, 80, 0), 'rgba(255,255,255,0.35)', 1)
  face(ctx, pt(0, 86, 0), EX, EZ, 120, 80, (w, h) => {
    ctx.fillStyle = '#1b2550'
    ctx.fillRect(0, 0, w, h)
    wash(
      ctx,
      w,
      h,
      [0, 0],
      [0, h],
      [
        [0, 'rgba(5,10,30,0)'],
        [1, 'rgba(5,10,30,0.5)'],
      ],
    )
    if (lift > 0) {
      const glow = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, 72)
      glow.addColorStop(0, `rgba(255,226,74,${0.95 * lift})`)
      glow.addColorStop(1, 'rgba(255,226,74,0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, w, h)
    }
  })

  // The lid, ribbon and bow, lifted and tipped away as the gift opens.
  ctx.save()
  if (lift > 0) {
    const e = lift * lift
    const c = pt(60, 93, 40)
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, lift - 0.35) / 0.65)
    ctx.translate(c[0] + e * 26, c[1] - (e * 120 + lift * 12))
    ctx.rotate(e * 0.3)
    ctx.translate(-c[0], -c[1])
  }
  face(ctx, pt(-7, 106, -7), EX, DOWN, 134, 26, (w, h) => {
    gingham(ctx, w, h)
    band(ctx, ribbon, true, 67, 20, h)
    wash(
      ctx,
      w,
      h,
      [0, 0],
      [0, h],
      [
        [0, 'rgba(255,255,255,0.16)'],
        [1, 'rgba(12,31,99,0.12)'],
      ],
    )
  })
  face(ctx, pt(127, 106, -7), EZ, DOWN, 94, 26, (w, h) => {
    gingham(ctx, w, h)
    ctx.fillStyle = 'rgba(12,31,99,0.22)'
    ctx.fillRect(0, 0, w, h)
    band(ctx, mix(ribbon, '#000000', 0.14), true, 47, 20, h)
    wash(
      ctx,
      w,
      h,
      [0, 0],
      [w, 0],
      [
        [0, 'rgba(12,20,40,0.06)'],
        [1, 'rgba(12,20,40,0.24)'],
      ],
    )
  })
  face(ctx, pt(-7, 106, -7), EX, EZ, 134, 94, (w, h) => {
    gingham(ctx, w, h)
    band(ctx, ribbon, true, 67, 20, h)
    band(ctx, ribbon, false, 47, 20, w)
    wash(
      ctx,
      w,
      h,
      [0, 0],
      [w, h],
      [
        [0, 'rgba(255,255,255,0.2)'],
        [1, 'rgba(12,31,99,0.04)'],
      ],
    )
  })
  edge(ctx, pt(-7, 106, -7), pt(127, 106, -7), 'rgba(255,255,255,0.6)', 1.2)
  edge(ctx, pt(127, 106, -7), pt(127, 106, 87), 'rgba(255,255,255,0.35)', 1)
  edge(ctx, pt(127, 80, -7), pt(127, 106, -7), 'rgba(255,255,255,0.3)', 1)
  edge(ctx, pt(-7, 80, -7), pt(127, 80, -7), 'rgba(12,20,40,0.3)', 1)
  const knot = pt(60, 106, 40)
  drawBow(ctx, knot[0], knot[1], ribbon)
  ctx.restore()

  ctx.restore()
}
