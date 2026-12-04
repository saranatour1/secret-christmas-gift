import {
  GIFTS_PER_DAY,
  NOTES_PER_DAY,
  NOTE_MAX_LENGTH,
} from '../../convex/lib/daily'
import { HIDE_AT_SCORE, PULL_AT_REPORTS } from '../../convex/lib/moderation'
import { SITE_TAGLINE } from './card'

/**
 * The site's llms.txt (see llmstxt.org): what it is and how it works, for AI
 * tools. Links point at `origin`, so a branch preview links to itself. The
 * numbers are the ones the backend enforces.
 */
export function llmsTxt(origin: string) {
  return `# Secret Christmas Gift

> ${SITE_TAGLINE} Open a gift to read a kind, anonymous note a stranger wrote, and write one for someone else.

- Each visitor can open ${GIFTS_PER_DAY} gifts and write ${NOTES_PER_DAY} notes a day. Their day starts at their own midnight.
- Notes are anonymous, up to ${NOTE_MAX_LENGTH} characters, and can't contain links. Nobody gets their own note.
- An AI check reads every note before it's given out. A note that reads as its writer struggling is never given out: the writer gets support and a kind note instead.
- Readers can vote a note up or down, or report it. A note voted down to ${HIDE_AT_SCORE} stops being given out, and so does one reported by ${PULL_AT_REPORTS} people, until a person reviews it.
- A note with more up votes than down votes can be shared. It gets its own page at ${origin}/n/<slug>, and an image card at ${origin}/og/<slug>.

## Pages

- [Secret Christmas Gift](${origin}/): open a gift to read a note, or write one. Opening gifts and writing notes need JavaScript.
`
}
