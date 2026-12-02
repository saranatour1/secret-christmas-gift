import { defineApp } from 'convex/server'
import auth from '@convex-dev/auth/convex.config.js'
import rateLimiter from '@convex-dev/rate-limiter/convex.config.js'

const app = defineApp()
app.use(auth)
app.use(rateLimiter)

export default app
