import { describe, expect, it } from 'vite-plus/test'

import { helplinesFor, telOf } from './helplines'

describe('helplinesFor', () => {
  it('lists local lines and the country’s page', () => {
    expect(helplinesFor('PS')).toEqual({
      lines: [
        { name: 'Sawa', number: '164' },
        { name: 'Sawa (Jerusalem)', number: '1800 500 121' },
      ],
      more: 'https://findahelpline.com/countries/ps',
    })
    expect(helplinesFor('us').lines[0].number).toBe('988')
  })

  it('points other countries at their findahelpline.com page', () => {
    expect(helplinesFor('JO')).toEqual({
      lines: [],
      more: 'https://findahelpline.com/countries/jo',
    })
  })

  it.each([undefined, null, '', 'XX', 'T1', 'USA', '<b>'])(
    'falls back to findahelpline.com for %j',
    (country) => {
      expect(helplinesFor(country)).toEqual({
        lines: [],
        more: 'https://findahelpline.com',
      })
    },
  )
})

describe('telOf', () => {
  it('dials only digits', () => {
    expect(telOf('1800 500 121')).toBe('tel:1800500121')
    expect(telOf('13 11 14')).toBe('tel:131114')
  })
})
