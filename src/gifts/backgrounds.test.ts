import { describe, expect, it } from 'vite-plus/test'

import { BACKGROUNDS, pickBackground } from './backgrounds'

describe('pickBackground', () => {
  it('can pick every background', () => {
    const picked = BACKGROUNDS.map(
      (_, i) => pickBackground(undefined, () => i / BACKGROUNDS.length).key,
    )
    expect(new Set(picked).size).toBe(BACKGROUNDS.length)
  })

  it('always picks a background, even after the only one', () => {
    for (const { key } of BACKGROUNDS) {
      expect(BACKGROUNDS).toContain(pickBackground(key))
    }
  })

  it.skipIf(BACKGROUNDS.length < 2)(
    'never picks the same background twice in a row',
    () => {
      let background = pickBackground()
      for (let i = 0; i < 30; i++) {
        const next = pickBackground(background.key)
        expect(next.key).not.toBe(background.key)
        background = next
      }
    },
  )
})
