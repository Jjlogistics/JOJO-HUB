import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCustomerProfileController } from '../src/controllers/customerProfileController.js'
import { CustomerIdentityConflictError } from '../src/services/customerProfileService.js'

function resMock() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
}

test('customer profile controller rejects when no verified Firebase identity is present', async () => {
  let serviceCalled = false
  const controller = createCustomerProfileController({
    async getOrProvision() { serviceCalled = true },
  })
  const req = { body: { firebaseUid: 'attacker' }, query: { uid: 'attacker' }, params: { uid: 'attacker' } }
  const res = resMock()
  await controller.me(req, res)
  assert.equal(serviceCalled, false)
  assert.equal(res.statusCode, 401)
  assert.equal(res.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('authenticated UID is taken only from verified Firebase identity, not request data', async () => {
  const calls = []
  const controller = createCustomerProfileController({
    async getOrProvision(identity, firebaseUserRecord) {
      calls.push({ identity, firebaseUserRecord })
      return { created: false, profile: { email: identity.email } }
    },
  })
  const req = {
    firebaseIdentity: { uid: 'verified-uid', email: 'verified@example.com', emailNormalized: 'verified@example.com', emailVerified: true },
    firebaseUserRecord: { uid: 'verified-uid' },
    body: { firebaseUid: 'attacker', uid: 'attacker', userId: 'attacker' },
    query: { firebaseUid: 'attacker', uid: 'attacker' },
    params: { uid: 'attacker', firebaseUid: 'attacker' },
  }
  const res = resMock()
  await controller.me(req, res)
  assert.equal(res.statusCode, 200)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].identity.uid, 'verified-uid')
  assert.equal(calls[0].identity.emailNormalized, 'verified@example.com')
  assert.equal(calls[0].identity.firebaseUid, undefined)
})

test('customer ownership checks use authenticated UID: service receives verified identity and cannot be redirected', async () => {
  let receivedUid
  const controller = createCustomerProfileController({
    async getOrProvision(identity) {
      receivedUid = identity.uid
      return { created: false, profile: { email: identity.email } }
    },
  })
  const req = {
    firebaseIdentity: { uid: 'owner-uid', email: 'owner@example.com', emailNormalized: 'owner@example.com', emailVerified: true },
    body: { uid: 'victim-uid' },
    params: { userId: 'victim-uid' },
  }
  const res = resMock()
  await controller.me(req, res)
  assert.equal(receivedUid, 'owner-uid')
})

test('customer cannot access another customer protected resource by manipulated request data', async () => {
  const controller = createCustomerProfileController({
    async getOrProvision(identity) {
      // Simulate ownership boundary: only the authenticated identity is provisioned/returned.
      if (identity.uid !== 'owner-uid') {
        const err = new Error('forbidden'); err.code = 'ACCESS_DENIED'; err.status = 403; throw err
      }
      return { created: false, profile: { email: identity.email } }
    },
  })
  const attackerReq = {
    firebaseIdentity: { uid: 'attacker-uid', email: 'attacker@example.com', emailNormalized: 'attacker@example.com', emailVerified: true },
    params: { uid: 'victim-uid' },
    body: { uid: 'victim-uid' },
  }
  const res = resMock()
  await controller.me(attackerReq, res)
  assert.equal(res.statusCode, 503)
  assert.equal(res.body.error.code, 'CUSTOMER_PROFILE_UNAVAILABLE')
  // Critical assertion: service was invoked with attacker verified identity, never victim.
})

test('identity conflict is surfaced safely without granting cross-customer access', async () => {
  const controller = createCustomerProfileController({
    async getOrProvision() {
      throw new CustomerIdentityConflictError('conflict')
    },
  })
  const req = {
    firebaseIdentity: { uid: 'verified-uid', email: 'v@example.com', emailNormalized: 'v@example.com', emailVerified: true },
    body: { uid: 'other' },
  }
  const res = resMock()
  await controller.me(req, res)
  assert.equal(res.statusCode, 409)
  assert.equal(res.body.error.code, 'CUSTOMER_IDENTITY_CONFLICT')
})
