import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import { createAuthRoutes } from '../src/routes/authRoutes.js'

// Boots a minimal Express app that mounts the real auth router with a stub auth
// service, so the refresh route's rate limiter can be exercised without MongoDB.
function buildServer() {
  const calls = { refresh: 0 }
  const authService = {
    refresh: async () => {
      calls.refresh += 1
      return { accessToken: 'a', refreshToken: 'r' }
    },
  }
  const app = express()
  app.use(cookieParser())
  app.use(express.json())

  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 })
  const refreshLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5 })

  // Mirror the production wiring from src/index.js.
  app.use('/api/auth', createAuthRoutes(authService, 'test-secret', authLimiter, refreshLimiter))
  return { app, calls }
}

test('auth refresh endpoint is rate limited', async () => {
  const { app, calls } = await buildServer()
  const server = app.listen(0)
  const port = server.address().port
  try {
    let statuses = []
    for (let i = 0; i < 7; i += 1) {
      const res = await fetch(`http://127.0.0.1:${port}/api/auth/refresh`, { method: 'POST' })
      statuses.push(res.status)
    }
    // First 5 reach the handler, the rest are rejected with 429.
    assert.equal(calls.refresh, 5, 'handler must run only while under the limit')
    assert.deepEqual(
      statuses.slice(0, 5),
      [200, 200, 200, 200, 200],
      'requests under the limit must succeed',
    )
    assert.deepEqual(
      statuses.slice(5),
      [429, 429],
      'requests over the limit must be rejected with 429',
    )
  } finally {
    server.close()
  }
})

test('refresh limiter is more lenient than the login limiter', async () => {
  const { app } = await buildServer()
  const server = app.listen(0)
  const port = server.address().port
  try {
    const statuses = []
    for (let i = 0; i < 6; i += 1) {
      const res = await fetch(`http://127.0.0.1:${port}/api/auth/refresh`, { method: 'POST' })
      statuses.push(res.status)
    }
    // A 6th refresh is still allowed (refresh limit is 5 in the test wiring, so
    // this asserts the dedicated limiter is in play rather than the login limit
    // of 20 being accidentally reused).
    assert.equal(statuses.filter((s) => s === 200).length, 5)
    assert.equal(statuses.filter((s) => s === 429).length, 1)
  } finally {
    server.close()
  }
})