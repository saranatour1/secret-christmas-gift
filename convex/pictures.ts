// Generates the page's background pictures on the Convex AI Gateway, for
// scripts/backgrounds.ts. Both functions are internal: only the Convex CLI
// can run them, and nothing in the app calls them.
import { convexGateway } from '@convex-dev/ai-sdk-provider'
import { generateImage } from 'ai'
import { v } from 'convex/values'

import { internalAction } from './_generated/server'

/** The image model, chosen for the most lifelike photos. */
export const PICTURE_MODEL = 'openai/gpt-image-2'

/**
 * Generates one picture and keeps it in file storage, replying with where
 * to download it. The script deletes it with `forget` once it has it.
 */
export const generate = internalAction({
  args: {
    prompt: v.string(),
    width: v.number(),
    height: v.number(),
    model: v.optional(v.string()),
  },
  returns: v.object({
    storageId: v.id('_storage'),
    url: v.string(),
    mediaType: v.string(),
  }),
  handler: async (ctx, { prompt, width, height, model = PICTURE_MODEL }) => {
    const { image, warnings } = await generateImage({
      model: convexGateway.imageModel(model),
      prompt,
      size: `${width}x${height}`,
    })
    for (const warning of warnings) console.warn(model, warning)
    const storageId = await ctx.storage.store(
      new Blob([new Uint8Array(image.uint8Array)], { type: image.mediaType }),
    )
    const url = await ctx.storage.getUrl(storageId)
    if (!url) throw new Error('The picture was stored but has no URL')
    return { storageId, url, mediaType: image.mediaType }
  },
})

/** Deletes a picture the script has downloaded. */
export const forget = internalAction({
  args: { storageId: v.id('_storage') },
  returns: v.null(),
  handler: async (ctx, { storageId }) => {
    await ctx.storage.delete(storageId)
    return null
  },
})
