import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestUrl } from '@tanstack/react-start/server'

/**
 * The site's origin, such as https://secrets.428.lol, for the absolute links
 * that link previews need. On the server it's read from the request, so
 * previews of a branch build point at that build.
 */
export const siteOrigin = createIsomorphicFn()
  .server(() => getRequestUrl().origin)
  .client(() => window.location.origin)
