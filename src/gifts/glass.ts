// A frosty window with a note written behind it. The visitor wipes the frost
// away with a finger or the mouse; it slowly fogs over again, and water that
// gathers while wiping runs down the glass in drops. `show` clears the whole
// pane in one sweep and keeps it clear; `hide` lets the frost back.

/** How the pane starts: frosted, wiped across the middle, or clear. */
export type GlassStart = 'fogged' | 'wiped' | 'clear'

export type Glass = {
  press: (x: number, y: number) => void
  move: (x: number, y: number) => void
  release: () => void
  show: () => void
  hide: () => void
  destroy: () => void
}

type Drop = { x: number; y: number; vy: number; r: number; seed: number }

/** Radius of the wiping fingertip, and the width of its soft edge, in CSS px. */
const TIP = 24
const RIM = 6
/**
 * Fairy lights out of focus behind the glass: where each one is, as fractions
 * of the pane, how big its glow is, as a fraction of the pane's shorter side,
 * and its color and brightness.
 */
const LIGHTS: ReadonlyArray<[number, number, number, string, number]> = [
  [0.08, 0.16, 0.2, '255,190,110', 0.55],
  [0.3, 0.1, 0.16, '255,120,90', 0.4],
  [0.52, 0.18, 0.2, '255,200,120', 0.5],
  [0.74, 0.1, 0.15, '140,220,170', 0.3],
  [0.94, 0.2, 0.2, '255,170,100', 0.5],
  [0.18, 0.78, 0.26, '255,180,100', 0.3],
  [0.84, 0.82, 0.24, '255,140,90', 0.28],
]
/** How fast the frost comes back once wiping stops, per second. */
const REGROW = 0.22
/** Seconds after the last wipe before the frost starts coming back. */
const REST = 1.4

export function createGlass(
  canvas: HTMLCanvasElement,
  options: { text: string; font: string; start: GlassStart },
): Glass {
  const ctx = canvas.getContext('2d')
  if (!ctx)
    return {
      press() {},
      move() {},
      release() {},
      show() {},
      hide() {},
      destroy() {},
    }
  const view = ctx
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // Behind the glass, with the note; the frosted view; frost∘mask; and the
  // mask itself: how much frost is left at each CSS pixel.
  const sharp = document.createElement('canvas')
  const frost = document.createElement('canvas')
  const comp = document.createElement('canvas')
  const mask = document.createElement('canvas')

  let w = 0
  let h = 0
  let dpr = 1
  let ready = false
  let dead = false
  let raf = 0
  let last = performance.now()
  let pinned = false
  let hold = false
  let blade = -1
  let surge = -1
  let idle = 0
  let tip: { x: number; y: number } | undefined
  let water = 0
  let drops: Array<Drop> = []

  function draw2d(c: HTMLCanvasElement) {
    const g = c.getContext('2d')
    if (!g) throw new Error('No 2D canvas')
    return g
  }

  function resize() {
    const cw = Math.max(1, Math.round(canvas.clientWidth))
    const ch = Math.max(1, Math.round(canvas.clientHeight))
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    if (cw === w && ch === h && ratio === dpr) return false
    w = cw
    h = ch
    dpr = ratio
    for (const c of [canvas, sharp, frost, comp]) {
      c.width = Math.round(w * dpr)
      c.height = Math.round(h * dpr)
    }
    mask.width = w
    mask.height = h
    fogAll()
    return true
  }

  /** Behind the glass: a warm room at dusk, filling `cw` × `ch`. */
  function room(g: CanvasRenderingContext2D, cw: number, ch: number) {
    const wall = g.createLinearGradient(0, 0, 0, ch)
    wall.addColorStop(0, '#6b4430')
    wall.addColorStop(1, '#3a2418')
    g.fillStyle = wall
    g.fillRect(0, 0, cw, ch)
    const unit = Math.min(cw, ch)
    for (const [x, y, r, rgb, alpha] of LIGHTS) {
      const glow = g.createRadialGradient(
        x * cw,
        y * ch,
        0,
        x * cw,
        y * ch,
        r * unit,
      )
      glow.addColorStop(0, `rgba(${rgb},${alpha})`)
      glow.addColorStop(1, `rgba(${rgb},0)`)
      g.fillStyle = glow
      g.fillRect(0, 0, cw, ch)
    }
  }

  function wrap(g: CanvasRenderingContext2D, text: string, max: number) {
    const lines: Array<string> = []
    let line = ''
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word
      if (!line || g.measureText(next).width <= max) line = next
      else {
        lines.push(line)
        line = word
      }
    }
    if (line) lines.push(line)
    return lines
  }

  function paintLayers() {
    // Through clear glass: the room, and the note.
    let g = draw2d(sharp)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    room(g, w, h)
    g.fillStyle = 'rgba(36,16,6,0.5)'
    g.fillRect(0, 0, w, h)
    let size = 26
    let lines: Array<string> = []
    for (; size >= 14; size--) {
      g.font = `500 ${size}px ${options.font}`
      lines = wrap(g, options.text, w - 44)
      if (lines.length * size * 1.3 <= h - 44) break
    }
    const lineHeight = size * 1.3
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#fff6e6'
    g.shadowColor = 'rgba(0,0,0,0.35)'
    g.shadowBlur = 6
    g.shadowOffsetY = 1
    const top = h / 2 - ((lines.length - 1) * lineHeight) / 2
    lines.forEach((line, i) => g.fillText(line, w / 2, top + i * lineHeight))
    g.shadowColor = 'transparent'

    // Through frost: the same room scattered into soft light, with beads of
    // condensation.
    const tiny = document.createElement('canvas')
    tiny.width = Math.max(8, Math.round(w / 14))
    tiny.height = Math.max(8, Math.round(h / 14))
    const t = draw2d(tiny)
    room(t, tiny.width, tiny.height)
    g = draw2d(frost)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.imageSmoothingEnabled = true
    g.imageSmoothingQuality = 'high'
    g.drawImage(tiny, 0, 0, w, h)
    g.fillStyle = 'rgba(238,226,212,0.62)'
    g.fillRect(0, 0, w, h)
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const beads = Math.round((w * h) / 80)
    for (let i = 0; i < beads; i++) {
      const x = rnd() * w
      const y = rnd() * h
      const r = 0.5 + rnd() * rnd() * 1.7
      g.fillStyle = 'rgba(40,52,56,0.12)'
      g.beginPath()
      g.arc(x + r * 0.35, y + r * 0.45, r * 0.8, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.35})`
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
  }

  function fogAll() {
    const m = draw2d(mask)
    m.globalCompositeOperation = 'source-over'
    m.fillStyle = '#000'
    m.fillRect(0, 0, mask.width, mask.height)
  }

  function clearAll() {
    draw2d(mask).clearRect(0, 0, mask.width, mask.height)
    drops = []
  }

  /** Wipes frost from a soft-edged circle. */
  function stamp(
    x: number,
    y: number,
    r: number,
    strength: number,
    rim: number,
  ) {
    const m = draw2d(mask)
    m.save()
    m.globalCompositeOperation = 'destination-out'
    const g = m.createRadialGradient(x, y, Math.max(0, r - rim), x, y, r + rim)
    g.addColorStop(0, `rgba(0,0,0,${strength})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    m.fillStyle = g
    m.beginPath()
    m.arc(x, y, r + rim, 0, Math.PI * 2)
    m.fill()
    m.restore()
  }

  function spawn(x: number, y: number, r: number) {
    if (drops.length >= 9) drops.shift()
    drops.push({
      x: Math.min(w - 4, Math.max(4, x)),
      y: Math.min(h - 6, y),
      vy: 0,
      r,
      seed: Math.random() * 100,
    })
  }

  function wipeTo(x: number, y: number) {
    if (!tip) return
    const dx = x - tip.x
    const dy = y - tip.y
    const len = Math.hypot(dx, dy)
    const n = Math.max(1, Math.ceil(len / 3))
    for (let i = 1; i <= n; i++) {
      stamp(tip.x + (dx * i) / n, tip.y + (dy * i) / n, TIP, 0.5, RIM)
    }
    water += len
    tip = { x, y }
    idle = 0
    drops = drops.filter((d) => Math.hypot(d.x - x, d.y - y) > TIP + d.r)
    if (water > 420) {
      water = 0
      spawn(x + (Math.random() - 0.5) * 8, y + TIP + 3, 4.2)
    }
  }

  // Heavy drops slide down, clearing a trail; small ones cling and dry up.
  function stepDrops(dt: number) {
    drops = drops.filter((d) => {
      const pull = d.r > 3.2 ? 900 * (1 - 3.2 / d.r) : 0
      d.vy = Math.max(0, d.vy + (pull - 7 * d.vy) * dt)
      const oy = d.y
      d.y += d.vy * dt
      d.x += Math.sin(d.seed + d.y / 13) * 0.03 * d.vy * dt
      if (d.y > oy) {
        const n = Math.max(1, Math.ceil((d.y - oy) / 2))
        for (let i = 1; i <= n; i++)
          stamp(d.x, oy + ((d.y - oy) * i) / n, d.r * 0.75, 1, 1)
        d.r -= 0.004 * (d.y - oy)
      } else d.r -= 0.3 * dt
      return d.r > 1.6 && d.y < h - 3
    })
  }

  function stepFog(dt: number) {
    const m = draw2d(mask)
    if (blade >= 0) {
      const to = blade + 1500 * dt * (w / 468)
      m.save()
      m.globalCompositeOperation = 'destination-out'
      m.fillStyle = 'rgba(0,0,0,0.96)'
      m.fillRect(blade, 0, to - blade + 1, h)
      m.restore()
      const from = blade
      drops = drops.filter((d) => d.x < from - 4 || d.x >= to)
      blade = to >= w ? -1 : to
      if (blade < 0) spawn(w - 8, h * 0.3, 4.4)
    }
    if (pinned || hold) return
    m.globalCompositeOperation = 'source-over'
    m.fillStyle = '#000'
    if (surge >= 0) {
      surge += dt
      m.globalAlpha = Math.min(1, dt * 7)
      m.fillRect(0, 0, w, h)
      m.globalAlpha = 1
      if (surge > 0.6) surge = -1
      return
    }
    idle += dt
    if (tip || idle < REST) return
    m.globalAlpha = REGROW * dt
    m.fillRect(0, 0, w, h)
    m.globalAlpha = 1
  }

  function render() {
    view.setTransform(1, 0, 0, 1, 0, 0)
    view.clearRect(0, 0, canvas.width, canvas.height)
    view.drawImage(sharp, 0, 0)
    const c = draw2d(comp)
    c.globalCompositeOperation = 'source-over'
    c.clearRect(0, 0, comp.width, comp.height)
    c.drawImage(frost, 0, 0)
    c.globalCompositeOperation = 'destination-in'
    c.imageSmoothingEnabled = true
    c.drawImage(mask, 0, 0, comp.width, comp.height)
    c.globalCompositeOperation = 'source-over'
    view.drawImage(comp, 0, 0)

    // Drops: small lenses with the room upside down in each, dark at the rim.
    view.setTransform(dpr, 0, 0, dpr, 0, 0)
    for (const d of drops) {
      const ry = d.r * (1 + Math.min(d.vy, 240) / 600)
      const span = d.r * 9
      view.save()
      view.beginPath()
      view.ellipse(d.x, d.y, d.r, ry, 0, 0, Math.PI * 2)
      view.clip()
      view.translate(d.x, d.y)
      view.scale(-1, -1)
      view.drawImage(
        sharp,
        (d.x - span) * dpr,
        (d.y - span) * dpr,
        span * 2 * dpr,
        span * 2 * dpr,
        -d.r,
        -ry,
        d.r * 2,
        ry * 2,
      )
      view.restore()
      const rim = view.createRadialGradient(d.x, d.y, d.r * 0.4, d.x, d.y, d.r)
      rim.addColorStop(0, 'rgba(0,0,0,0)')
      rim.addColorStop(1, 'rgba(0,0,0,0.45)')
      view.fillStyle = rim
      view.beginPath()
      view.ellipse(d.x, d.y, d.r, ry, 0, 0, Math.PI * 2)
      view.fill()
      view.fillStyle = 'rgba(255,255,255,0.75)'
      view.beginPath()
      view.arc(
        d.x - d.r * 0.3,
        d.y - ry * 0.42,
        Math.max(0.6, d.r * 0.18),
        0,
        Math.PI * 2,
      )
      view.fill()
    }
  }

  function frame(now: number) {
    if (dead) return
    const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000))
    last = now
    if (resize() && ready) paintLayers()
    if (ready) {
      stepFog(dt)
      stepDrops(dt)
      render()
    }
    raf = requestAnimationFrame(frame)
  }

  // A band wiped across the middle, held until the visitor touches the glass.
  function wipeBand() {
    for (const [y0, y1] of [
      [0.44, 0.4],
      [0.6, 0.56],
    ]) {
      tip = { x: w * 0.1, y: h * y0 }
      for (let i = 1; i <= 40; i++) {
        const t = i / 40
        const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI * 2) * 0.03
        wipeTo(w * (0.1 + 0.8 * t), h * y)
      }
    }
    tip = undefined
    water = 0
    drops = []
    spawn(w * 0.72, h * 0.6 + TIP + 3, 4.2)
    hold = true
  }

  const font = document.fonts.load(`500 24px ${options.font}`).catch(() => [])
  void font.then(() => {
    if (dead) return
    resize()
    paintLayers()
    ready = true
    if (options.start === 'clear' || reduce) {
      clearAll()
      pinned = true
    } else if (options.start === 'wiped') wipeBand()
  })
  raf = requestAnimationFrame(frame)

  return {
    press(x, y) {
      hold = false
      tip = { x, y }
      stamp(x, y, TIP, 0.5, RIM)
      idle = 0
    },
    move(x, y) {
      wipeTo(x, y)
    },
    release() {
      if (!tip) return
      if (water > 80)
        spawn(tip.x, tip.y + TIP + 3, Math.min(4.6, 3.4 + water / 400))
      water = 0
      tip = undefined
    },
    show() {
      hold = false
      pinned = true
      surge = -1
      if (reduce) clearAll()
      else blade = 0
    },
    hide() {
      hold = false
      pinned = false
      blade = -1
      if (reduce) fogAll()
      else surge = 0
    },
    destroy() {
      dead = true
      cancelAnimationFrame(raf)
    },
  }
}
