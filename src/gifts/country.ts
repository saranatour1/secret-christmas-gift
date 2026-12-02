import { createServerFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'

/**
 * The visitor's country, as Cloudflare sees it, so the support screen can
 * show their local helplines. Asked only when that screen opens, and not kept.
 * Undefined in local development.
 */
export const visitorCountry = createServerFn({ method: 'GET' }).handler(
  () => getRequestHeader('cf-ipcountry') ?? null,
)
