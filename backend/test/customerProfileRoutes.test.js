import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createFirebaseAuthMiddleware } from '../src/middleware/firebaseAuthMiddleware.js'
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

test('customer profile route verifies Firebase bearer tokens before provisioning', async () => {
  const projectId = 'jojo-hub-sandbox'
  const firebaseApp = { name: 'test-app' }
  const admin = {
    app: () => firebaseApp,
    auth: () => ({
      async verifyIdToken(token, checkRevoked) {
        assert.equal(token, 'local-test-token')
        assert.equal(checkRevoked, true)
        return {
          uid: 'firebase-user-1',
          aud: projectId,
          iss: `https://securetoken.google.com/${projectId}`,
          email: 'User@Example.com',
          email_verified: true,
        }
      },
      async getUser(uid) {
        assert.equal(uid, 'firebase-user-1')
        return {
          uid,
          email: 'User@Example.com',
          emailVerified: true,
          disabled: false,
          providerData: [{ providerId: 'password' }],
        }
      },
    }),
  }
  const authenticate = createFirebaseAuthMiddleware({
    initialize: () => ({ admin, projectId }),
  })
  const identities = []
  const app = express()
  app.use('/api/customer', createCustomerProfileRoutes(null, {
    authenticate,
    service: {
      async getOrProvision(identity, firebaseUserRecord) {
        identities.push({ identity, firebaseUserRecord })
        return {
          created: true,
          profile: {
            email: identity.email,
            emailVerified: true,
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
      emailVerified: true,
      profileComplete: false,
    })
  })

  assert.equal(identities.length, 1)
  assert.equal(identities[0].identity.uid, 'firebase-user-1')
  assert.equal(identities[0].identity.emailNormalized, 'user@example.com')
})
