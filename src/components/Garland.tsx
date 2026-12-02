const COLORS = ['#ffcf6b', '#ff8a5b', '#e2574c', '#8fd3ad', '#ffd9a0']
const WIDTH = 1440
const SCALLOP = 120
const DIP = 46

type Bulb = { x: number; y: number; color: string; delay: number }

/** Three bulbs along each scallop of wire. */
const bulbs: Array<Bulb> = []
for (let i = 0; i * SCALLOP < WIDTH; i++) {
  const x0 = i * SCALLOP
  for (const t of [0.22, 0.5, 0.78]) {
    const x = x0 + t * SCALLOP
    const y = (1 - t) ** 2 * 8 + 2 * (1 - t) * t * DIP + t * t * 8
    const n = bulbs.length
    bulbs.push({
      x,
      y,
      color: COLORS[n % COLORS.length],
      delay: (n % 4) * -0.8,
    })
  }
}

let wire = 'M0 8'
for (let x = 0; x < WIDTH; x += SCALLOP) {
  wire += ` Q${x + SCALLOP / 2} ${DIP} ${x + SCALLOP} 8`
}

/** A string of fairy lights along the top of the page. */
export function Garland() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-1/2 -ml-[720px] h-[72px] w-[1440px]"
    >
      <svg width={WIDTH} height="72" viewBox={`0 0 ${WIDTH} 72`}>
        <path d={wire} fill="none" stroke="#3a2a22" strokeWidth="2" />
        {bulbs.map((b) => (
          <g key={b.x}>
            <circle
              className="twinkle"
              style={{ animationDelay: `${b.delay}s` }}
              cx={b.x}
              cy={b.y + 14}
              r="13"
              fill={b.color}
              opacity=".45"
            />
            <rect
              x={b.x - 3.5}
              y={b.y - 1}
              width="7"
              height="6"
              rx="1.5"
              fill="#3a2a22"
            />
            <ellipse cx={b.x} cy={b.y + 13} rx="5.5" ry="8" fill={b.color} />
          </g>
        ))}
      </svg>
    </div>
  )
}
