// The part of the Workers runtime the app uses (see start.ts and __root.tsx).
declare module 'cloudflare:workers' {
  /** Keeps the Worker running until `promise` settles, after it replies. */
  export function waitUntil(promise: Promise<unknown>): void

  /** The Worker's variables, from `vars` in wrangler.jsonc. */
  export const env: { DATABUDDY_WEBSITE_ID: string }
}
