// The part of the Workers runtime the app uses (see start.ts).
declare module 'cloudflare:workers' {
  /** Keeps the Worker running until `promise` settles, after it replies. */
  export function waitUntil(promise: Promise<unknown>): void
}
