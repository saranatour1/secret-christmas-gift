// The Convex functions the app calls. `api` is convex/api/, so a call reads
// `api.gifts.openNext` without spelling out the folder; `authApi` is sign-in,
// from convex/auth.ts. See convex/README.md for where each one is written.
import { api as generated } from '../../convex/_generated/api'

export const api = generated.api
export const authApi = generated.auth
