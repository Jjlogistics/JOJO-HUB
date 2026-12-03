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

test('customer profile controller rejects when no authenticated identity is present', async () => {
  let serviceCalled = false
  const controller = createCustomerProfileController({
    async getOrProvision() { serviceCalled = true },
  })
  const req = { body: { userId: 'attacker' }, query: { uid: 'attacker' }, params: { uid: 'attacker' } }
  const res = resMock()
  await controller.me(req, res)
  assert.equal(serviceCalled, false)
  assert.equal(res.statusCode, 401)
  assert.equal(res.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('authenticated id is taken only from the verified JWT identity, not request data', async () => {
  const calls = []
  const controller = createCustomerProfileController({
    async getOrProvision(identity) {
      calls.push({ identity })
      return { created: false, profile: { email: identity.email } }
    },
  })
  const req = {
    user: { id: 'verified-uid', email: 'verified@example.com', role: 'customer' },
    body: { userId: 'attacker', uid: 'attacker' },
    query: { userId: 'attacker', uid: 'attacker' },
    params: { uid: 'attacker', userId: 'attacker' },
  }
  const res = resMock()
  await controller.me(req, res)
  assert.equal(res.statusCode, 200)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].identity.id, 'verified-uid')
  assert.equal(calls[0].identity.email, 'verified@example.com')
})

test('customer ownership checks use authenticated id and cannot be redirected', async () => {
  let receivedId
  const controller = createCustomerProfileController({
    async getOrProvision(identity) {
      receivedId = identity.id
      return { created: false, profile: { email: identity.email } }
    },
  })
  const req = {
    user: { id: 'owner-uid', email: 'owner@example.com', role: 'customer' },
    body: { uid: 'victim-uid' },
    params: { userId: 'victim-uid' },
  }
  const res = resMock()
  await controller.me(req, res)
  assert.equal(receivedId, 'owner-uid')
})

test('customer cannot access another customer protected resource by manipulated request data', async () => {
  const controller = createCustomerProfileController({
    async getOrProvision(identity) {
      if (identity.id !== 'owner-uid') {
        const err = new Error('forbidden'); err.code = 'ACCESS_DENIED'; err.status = 403; throw err
      }
      return { created: false, profile: { email: identity.email } }
    },
  })
  const attackerReq = {
    user: { id: 'attacker-uid', email: 'attacker@example.com', role: 'customer' },
    params: { uid: 'victim-uid' },
    body: { uid: 'victim-uid' },
  }
  const res = resMock()
  await controller.me(attackerReq, res)
  assert.equal(res.statusCode, 503)
  assert.equal(res.body.error.code, 'CUSTOMER_PROFILE_UNAVAILABLE')
})

test('identity conflict is surfaced safely without granting cross-customer access', async () => {
  const controller = createCustomerProfileController({
    async getOrProvision() {
      throw new CustomerIdentityConflictError('conflict')
    },
  })
  const req = {
    user: { id: 'verified-uid', email: 'v@example.com', role: 'customer' },
    body: { uid: 'other' },
  }
  const res = resMock()
  await controller.me(req, res)
  assert.equal(res.statusCode, 409)
  assert.equal(res.body.error.code, 'CUSTOMER_IDENTITY_CONFLICT')
})