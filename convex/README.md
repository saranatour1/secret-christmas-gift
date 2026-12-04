# convex/

Secret Christmas Gift's backend. Written for people and coding agents alike:
start here, then open the file the map points to. `tests/layout.test.ts`
checks the rules below and fails if this map misses a file.

## The layout

```
convex/
  api/     the API the app calls. Thin files that only re-export.
  model/   where functions are written, one file per feature.
  lib/     plain helpers and rules. No Convex functions here.
  tests/   tests for the backend: convex-test suites and plain ones.
  schema.ts  convex.config.ts  auth.ts  auth.config.ts
```

The split follows ianmacartney/code-organization-pattern: code is organized
by feature in `model/`, and the public API is organized for callers in
`api/`, without losing jump-to-definition.

- `model/<feature>.ts` writes the queries, mutations and actions. Public ones
  are not exported one by one: they leave the file only inside one object,
  `export const giftsApi = { today, openNext, writeNote, vote, report, shared }`.
  Convex doesn't register functions inside an object, so they exist once,
  where `api/` re-exports them. Internal functions are exported directly and
  stay at `internal.model.<feature>.<name>`.
- `api/<feature>.ts` is one line:
  `export const { today, openNext, writeNote, vote, report, shared } = giftsApi`.
  That is what registers them. Jump to definition goes `api/` → `model/` in
  one hop.
- The root keeps only the files Convex reads from there. `auth.ts` stays at
  the root too: Convex Auth sets sign-in up from it, and the app reaches it as
  `authApi`.
- Every file in `tests/` has two dots in its name (`*.test.ts`,
  `*.fixtures.ts`): Convex skips those, so tests are never deployed.

## Calling things

| From                       | Public function                                                                     | Internal function                  |
| -------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------- |
| The page (`src/gifts`)     | `c.mutation(api.gifts.openNext, …)` on a `ConvexHttpClient`, `api` from `#/lib/api` | not reachable                      |
| The Worker (`src/session`) | `authApi.signInAnonymously`, `authApi.refreshSession`, from `#/lib/api`             | not reachable                      |
| Backend code and tests     | `api.api.gifts.openNext` (from `_generated/api`)                                    | `internal.model.noteCheck.checked` |
| The CLI and the dashboard  | `api/gifts:openNext`                                                                | `model/review:queue`               |

`#/lib/api` is `api.api` from `_generated/api`, so the app never spells out
the folder. The page also imports what it shares with the backend straight
from `lib/`: the daily limits, the sayings, and the report and rejection
reasons.

## Adding a function

- Write it in the feature's file in `model/` (or a new `model/<feature>.ts`).
- Public: add its name to the file's `…Api` object, and to the matching
  `export const { … }` line in `api/<feature>.ts` (make that file if it's
  new). Internal: export it directly.
- Find out who is calling with `visitorOf` (`lib/sessions.ts`), and count it
  against a rate limit in `lib/limits.ts` when a visitor can repeat it.
- New file? Add it to the map below. Run `npx convex dev` to regenerate
  `_generated/`, then `vp check` and `vp test`.

## The map

### Root

| File               | What it is                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `schema.ts`        | The tables: users, notes, decks, and the old images.                                           |
| `convex.config.ts` | The components: Convex Auth, the rate limiter, and the workpool for AI checks.                 |
| `auth.ts`          | Anonymous sign-in, which only the site's Worker can call, and refreshing and ending a session. |
| `auth.config.ts`   | Convex Auth's token provider.                                                                  |

### api/ (re-exports only)

`api/gifts.ts`, `api/noteCheck.ts`. Each re-exports the `…Api` object of the
`model/` file with the same path.

### model/

| File                 | What it owns                                                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `model/gifts.ts`     | Gifts: what a visitor has left today, opening the next note, writing one, voting, reporting, and the note behind a share link.   |
| `model/noteCheck.ts` | The AI check on new notes: saving one as pending, checking it in the workpool, saving the verdict, and where a writer's note is. |
| `model/review.ts`    | A person's say, from the dashboard: the review queue, approving and rejecting notes. Internal only.                              |
| `model/painter.ts`   | Paints the page's background with Claude Opus, for `scripts/backgrounds.ts`. Internal only.                                      |
| `model/users.ts`     | The user an anonymous sign-in creates. Internal only.                                                                            |
| `model/seed.ts`      | `testRunInternal`: adds the kind notes in `lib/kindNotes.ts` as approved notes, for trying the app out. Internal only.           |

### lib/ (helpers, no functions)

| File                | What it is                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| `lib/daily.ts`      | The daily limits and the longest note, shared with the page, and when a visitor's day starts.                 |
| `lib/deck.ts`       | Choosing a visitor's next note without repeats (`choose`).                                                    |
| `lib/distress.ts`   | Patterns that tell a writer is struggling, in English and Arabic (`signalsDistress`).                         |
| `lib/kindNotes.ts`  | Kind notes in English and Arabic, for trying the app out (see `model/seed.ts`).                               |
| `lib/limits.ts`     | Every rate limit (`rateLimiter`), and how many a visitor has left today (`left`).                             |
| `lib/messages.ts`   | The built-in sayings, the first notes.                                                                        |
| `lib/moderation.ts` | Which notes can be given out (`dealableFor`) or shared (`isShareable`), links in notes, and report reasons.   |
| `lib/sessions.ts`   | How long a session lasts, whether it's still live, and who is calling (`visitorOf`).                          |
| `lib/slugs.ts`      | A note's random share address (`newSlug`).                                                                    |
| `lib/verdict.ts`    | The AI check's rules: the prompt, the models and judges, cleaning a note, and turning answers into a verdict. |

### tests/

| File                           | What it checks                                                       |
| ------------------------------ | -------------------------------------------------------------------- |
| `tests/layout.test.ts`         | This layout, and that this map names every file.                     |
| `tests/buckets.test.ts`        | Every rate limit bucket, against the real functions.                 |
| `tests/limits.test.ts`         | When a visitor's day starts, and choosing notes.                     |
| `tests/moderation.test.ts`     | Which notes are given out and shared, and links in notes.            |
| `tests/moderation.fixtures.ts` | Example notes for the AI check, with what it should decide.          |
| `tests/noteCheck.test.ts`      | The AI check end to end, with the AI Gateway out of reach.           |
| `tests/reports.test.ts`        | Reports and votes, and both reaching the review queue.               |
| `tests/review.test.ts`         | The review functions reviewers run from the dashboard.               |
| `tests/seed.test.ts`           | The kind notes meet a visitor note's rules, and `testRunInternal`.   |
| `tests/sessions.test.ts`       | Anonymous sessions: starting one, who is asking, and ended sessions. |
| `tests/share.test.ts`          | Which notes a share link shows, and their random slugs.              |
| `tests/verdict.test.ts`        | The AI check's rules, with a fake model.                             |
