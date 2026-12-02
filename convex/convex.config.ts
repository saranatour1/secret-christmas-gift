import { defineApp } from 'convex/server'
import auth from '@convex-dev/auth/convex.config.js'
import rateLimiter from '@convex-dev/rate-limiter/convex.config.js'
import workpool from '@convex-dev/workpool/convex.config.js'

const app = defineApp()
app.use(auth)
app.use(rateLimiter)
app.use(workpool, { name: 'noteCheckPool' })

export default app
