import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cors from 'cors'
import helmet from 'helmet'
import { loadEnv } from './config/env.js'
import { connectDatabase, closeDatabase, getDatabase } from './config/db.js'
import cookieParser from 'cookie-parser'
import { AuthService } from './services/authService.js'
import { csrfMiddleware, issueCsrfToken } from './middleware/csrf.js'
import healthRoutes from './routes/healthRoutes.js'
import { createAuthRoutes } from './routes/authRoutes.js'
import rateLimit from 'express-rate-limit'
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js'

const env = loadEnv()

const app = express()

// Simple in-memory store for the auth rate limiter that supports full reset
// between test runs, ensuring test isolation without disabling rate limiting.
class TestRateLimitStore {
  constructor() {
    this.hits = new Map()
    this.resetTimes = new Map()
  }
  async init() { return undefined }
  async increment(key) {
    const now = Date.now()
    const windowMs = 15 * 60 * 1000
    const resetTime = this.resetTimes.get(key)
    if (!resetTime || now > resetTime) {
      this.hits.set(key, 1)
      this.resetTimes.set(key, now + windowMs)
      return { totalHits: 1 }
    }
    const hits = (this.hits.get(key) || 0) + 1
    this.hits.set(key, hits)
    return { totalHits: hits }
  }
  async decrement(key) {
    const hits = this.hits.get(key)
    if (hits !== undefined) {
      this.hits.set(key, Math.max(0, hits - 1))
    }
  }
  async resetKey(key) {
    this.hits.delete(key)
    this.resetTimes.delete(key)
  }
  async resetAll() {
    this.hits.clear()
    this.resetTimes.clear()
  }
}

const testRateLimitStore = new TestRateLimitStore()
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  store: testRateLimitStore,
})

app.use(helmet())
app.use(cors({
  origin: env.CORS_ORIGIN ? env.CORS_ORIGIN.split(',') : true,
  credentials: true,
}))
app.use(cookieParser())
app.use(express.json({ limit: '1mb' }))

app.use('/api', healthRoutes)
app.use(csrfMiddleware)
app.get('/api/csrf-token', issueCsrfToken)

export { app, env }

export async function start(port) {
  try {
    if (typeof app._authRouter !== 'undefined') {
      try {
        const stack = app._router?.stack || []
        const idx = stack.findIndex((r) => r === app._authRouter)
        if (idx >= 0) stack.splice(idx, 1)
      } catch {}
      app._authRouter = undefined
    }
    await connectDatabase(env)
    // Fully reset the rate limiter store between test runs for isolation.
    // Rate limiting remains enabled; only the per-test hit counts are cleared.
    await testRateLimitStore.resetAll()
    const authService = new AuthService(getDatabase(), env.JWT_SECRET, env.JWT_REFRESH_SECRET)
    const authRouter = createAuthRoutes(authService, env.JWT_SECRET, authLimiter)
    app._authRouter = authRouter
    app.use('/api/auth', authRouter)
    if (!app._hasErrorHandlers) {
      app.use(notFoundHandler)
      app.use(errorHandler)
      app._hasErrorHandlers = true
    }
  } catch (error) {
    console.error('Database connection failed', { message: error?.message })
  }
  const listenPort = (port !== undefined && port !== null) ? port : env.PORT
  const server = app.listen(listenPort, () => {
    console.log(`JOJO HUB backend listening on port ${listenPort}`)
  })
  process.removeAllListeners('SIGINT')
  process.removeAllListeners('SIGTERM')
  const shutdown = async () => {
    try { server.close() } catch {}
    try { await closeDatabase() } catch {}
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  await new Promise((resolve) => server.on('listening', resolve))
  return server
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] || '')) {
  start().catch((error) => {
    console.error('Failed to start backend', { message: error?.message })
    process.exit(1)
  })
}
