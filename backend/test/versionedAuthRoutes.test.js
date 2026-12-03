import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import cookieParser from 'cookie-parser'
import { createUserRoutes } from '../routes/userRoutes.js'
import { signAccessToken } from '../src/utils/authTokens.js'

const JWT_SECRET = 'test-secret-for-versioned-auth-routes'

test('versioned user routes use the canonical JWT auth flow', async () => {
  const app = express()
  app.use(cookieParser())
  const passThrough = (req, res, next) => next()
  const authService = {
    async getProfile(id) {
      return { id }
    },
  }
  app.use('/api/v1/users', createUserRoutes(authService, JWT_SECRET, passThrough))

  const token = signAccessToken({
    _id: 'customer-1',
    role: 'customer',
    email: 'customer@example.com',
  }, JWT_SECRET)
  const server = await new Promise((resolve) => {
    const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer))
  })
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/users/me`, {
      headers: { cookie: `accessToken=${token}` },
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { user: { id: 'customer-1' } })
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
  }
})
