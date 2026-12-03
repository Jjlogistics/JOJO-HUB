import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createCustomerProfileRoutes } from '../src/routes/customerProfileRoutes.js'

async function withServer(app, run) {
  const server = await new Promise((resolve) => {
    const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer))
  })
  try {
    await run(`http://127.0.0.1:${server.address().port}`)
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve()))
  }
}

function jwtAuth(req, res, next) {
  const header = req.headers.authorization || ''
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' })
  }
  req.user = { id: 'user-1', role: 'customer', email: 'User@Example.com' }
  next()
}

test('customer profile route verifies JWT bearer tokens before provisioning', async () => {
  const identities = []
  const app = express()
  app.use('/api/customer', createCustomerProfileRoutes(null, {
    authenticate: jwtAuth,
    service: {
      async getOrProvision(identity) {
        identities.push({ identity })
        return {
          created: true,
          profile: {
            email: identity.email,
            profileComplete: false,
          },
        }
      },
    },
  }))

  await withServer(app, async (baseUrl) => {
    const denied = await fetch(`${baseUrl}/api/customer/me`)
    assert.equal(denied.status, 401)

    const response = await fetch(`${baseUrl}/api/customer/me`, {
      headers: { authorization: 'Bearer local-test-token' },
    })
    assert.equal(response.status, 201)
    assert.deepEqual((await response.json()).data, {
      email: 'User@Example.com',
      profileComplete: false,
    })
  })

  assert.equal(identities.length, 1)
  assert.equal(identities[0].identity.id, 'user-1')
  assert.equal(identities[0].identity.email, 'User@Example.com')
})