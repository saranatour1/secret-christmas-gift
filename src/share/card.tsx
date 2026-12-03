export const CARD_WIDTH = 1200
export const CARD_HEIGHT = 630

/** What the site's own card says, for links to the home page. */
export const SITE_TAGLINE = 'Someone left a small secret note for you.'

/** The heading on a shared note's card. The site's own card has none. */
export const NOTE_HEADING = 'A note from a stranger'

/** What a card shows. The heading goes above the text, when there is one. */
export type Card = { text: string; host: string; heading?: string }

const SNOW: ReadonlyArray<[number, number, number]> = [
  [60, 80, 6],
  [170, 520, 5],
  [250, 40, 4],
  [330, 590, 7],
  [470, 22, 5],
  [610, 600, 4],
  [760, 30, 6],
  [880, 590, 5],
  [990, 60, 4],
  [1100, 140, 6],
  [1150, 470, 5],
  [1040, 600, 7],
  [30, 330, 5],
  [1170, 300, 4],
]

export function textSize(text: string) {
  if (text.length <= 60) return 64
  if (text.length <= 120) return 52
  if (text.length <= 200) return 42
  return 36
}

export function ShareCard({ text, host, heading }: Card) {
  return (
    <div
      style={{
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        backgroundImage:
          'linear-gradient(160deg, #1f2b44 0%, #33283a 50%, #5b3a28 100%)',
        fontFamily: 'Nunito',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: -200,
          top: -260,
          width: 760,
          height: 760,
          borderRadius: 380,
          backgroundImage:
            'radial-gradient(circle, rgba(255, 196, 120, 0.5) 0%, rgba(255, 196, 120, 0) 70%)',
        }}
      />
      {SNOW.map(([x, y, size]) => (
        <div
          key={`${x}-${y}`}
          style={{
            position: 'absolute',
            left: x,
            top: y,
            width: size,
            height: size,
            borderRadius: size,
            backgroundColor: 'rgba(255, 255, 255, 0.8)',
          }}
        />
      ))}
      <div style={{ display: 'flex', position: 'relative' }}>
        <div
          style={{
            position: 'absolute',
            left: 10,
            top: 16,
            right: -10,
            bottom: -16,
            borderRadius: 28,
            backgroundColor: 'rgba(20, 8, 2, 0.4)',
          }}
        />
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            position: 'relative',
            width: 960,
            padding: '48px 64px 40px',
            borderRadius: 28,
            backgroundColor: '#fffaf0',
          }}
        >
          {heading ? (
            <div style={{ fontSize: 26, fontWeight: 800, color: '#a63a2b' }}>
              {heading}
            </div>
          ) : null}
          <div
            style={{
              marginTop: heading ? 18 : 0,
              fontFamily: 'Shantell Sans',
              fontSize: textSize(text),
              lineHeight: 1.35,
              color: '#3d2418',
            }}
          >
            {text}
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginTop: 30,
              fontSize: 24,
              fontWeight: 800,
              color: '#7a5a48',
            }}
          >
            <div>Secret Christmas Gift</div>
            <div>{host}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
