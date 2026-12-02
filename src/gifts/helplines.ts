// Where a writer who seems to be struggling can find someone to talk to.
// findahelpline.com lists free, confidential helplines for every country and
// keeps them current, so it's always offered. A few well-known lines are
// listed here too, so they're one tap away. Check them before adding more:
// numbers change (Sawa's moved from 121 to 164).

export type Helpline = {
  name: string
  /** What to dial, as shown. */
  number: string
  /** Whether it also takes text messages. */
  text?: boolean
}

const LINES: Partial<Record<string, Array<Helpline>>> = {
  US: [{ name: '988 Suicide & Crisis Lifeline', number: '988', text: true }],
  CA: [{ name: '9-8-8 Suicide Crisis Helpline', number: '988', text: true }],
  GB: [{ name: 'Samaritans', number: '116 123' }],
  IE: [{ name: 'Samaritans', number: '116 123' }],
  AU: [{ name: 'Lifeline', number: '13 11 14' }],
  PS: [
    { name: 'Sawa', number: '164' },
    { name: 'Sawa (Jerusalem)', number: '1800 500 121' },
  ],
}

/**
 * Helplines for a visitor in `country`, a two-letter code from Cloudflare.
 * Unknown countries get findahelpline.com's page for every country.
 */
export function helplinesFor(country?: string | null) {
  const code = country?.toUpperCase()
  if (!code || !/^[A-Z]{2}$/.test(code) || code === 'XX' || code === 'T1') {
    return { lines: [], more: 'https://findahelpline.com' }
  }
  return {
    lines: LINES[code] ?? [],
    more: `https://findahelpline.com/countries/${code.toLowerCase()}`,
  }
}

/** A number as a phone link. */
export function telOf(number: string) {
  return `tel:${number.replace(/[^\d+]/g, '')}`
}
