import test from 'node:test'
import assert from 'node:assert/strict'
import { createOrderExpiryHandler } from '../src/orderExpiry.js'
import { ProjectIsolationError } from '../src/sandboxIsolation.js'

test('expireUnpaidOrdersScheduled rejects an unapproved project identity before repository.expireUnpaidOrders executes', async () => {
  const calls = []
  const repository = {
    async expireUnpaidOrders() {
      calls.push('expireUnpaidOrders')
      return { expired: 0 }
    },
  }

  const handler = createOrderExpiryHandler({
    repository,
    env: { GCLOUD_PROJECT: 'demo-jojo-hub-guard-refusal' },
  })

  await assert.rejects(handler(), (error) => {
    assert.ok(error instanceof ProjectIsolationError)
    assert.strictEqual(error.code, 'failed-precondition')
    assert.strictEqual(error.reason, 'project-not-allowed')
    assert.match(error.message, /only available in the jojo-hub-sandbox project/)
    return true
  })

  assert.deepEqual(calls, [])
})
