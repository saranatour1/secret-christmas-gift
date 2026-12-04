// Paints the page's background with Claude Opus on the Convex AI Gateway, for
// scripts/backgrounds.ts. Opus paints it as HTML and SVG; the script draws
// that into a canvas. Internal: only the Convex CLI can run it, and nothing
// in the app calls it.
import { convexGateway } from '@convex-dev/ai-sdk-provider'
import { streamText } from 'ai'
import { v } from 'convex/values'

import { internalAction } from '../_generated/server'

/** The model that paints, as a Convex AI Gateway model name. */
export const PAINTER = 'anthropic/claude-opus-5.5'

/** What the app looks like, and the rules for every painting. */
const INSTRUCTIONS = `You paint the background for Secret Christmas Gift, a small, cozy website where strangers leave each other short kind notes. Each day a visitor opens up to three wrapped gifts, each holding a note from someone they will never meet, and can write a note of their own. The page looks like a craft table at Christmas: cream paper cards, gift tags tied with string, red and white gingham, a string of colored fairy lights along the top, polaroid snapshots, a handwritten feel. It is warm, gentle and a little whimsical.

Your painting fills the whole screen behind all of that, so it sets the mood without ever taking over: soft, quiet and low in contrast, so the cream cards and red gingham on top stand out clearly.

Paint like a soft gouache or watercolor illustration from a picture book: layered translucent washes, gentle gradients, soft edges and no hard outlines, a little dreamy, as if seen through falling snow. SVG filters such as feGaussianBlur, feTurbulence and feDisplacementMap are welcome for softness, glow and paint texture.

Reply with one HTML fragment and nothing else: a single <div> of exactly the size asked for, with position:relative and overflow:hidden, holding inline SVG and CSS. Start with <div and end with </div>, with no code fences and no explanation.

Rules:
- No <script>, no event handler attributes, no <foreignObject>, no links or external resources of any kind (no URLs, fonts, images or @import).
- No text, letters or numbers anywhere in the picture.
- Keep it compact: draw repeated things like snowflakes with a few <symbol>, <pattern> or repeating CSS gradient tiles rather than one by one, with tile sizes that don't line up so the repeats can't be seen. Use whole numbers for coordinates.`

/** Paints one background from a brief, replying with its HTML. */
export const paint = internalAction({
  args: { brief: v.string(), width: v.number(), height: v.number() },
  returns: v.string(),
  handler: async (_ctx, { brief, width, height }) => {
    const result = streamText({
      model: convexGateway.messages(PAINTER),
      instructions: INSTRUCTIONS,
      prompt: `Paint the background, ${width}px wide and ${height}px tall. ${brief}`,
      maxOutputTokens: 64000,
      providerOptions: { anthropic: { effort: 'high' } },
    })
    const [text, finishReason] = await Promise.all([
      result.text,
      result.finishReason,
    ])
    if (finishReason !== 'stop') {
      throw new Error(`The painting stopped early (${finishReason})`)
    }
    const start = text.indexOf('<div')
    const end = text.lastIndexOf('</div>')
    if (start < 0 || end < start) {
      throw new Error('The reply has no <div> in it')
    }
    return text.slice(start, end + '</div>'.length)
  },
})
