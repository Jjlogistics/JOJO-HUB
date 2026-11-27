import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CartRepository } from '../src/repositories/cartRepository.js'

test('merge repository predicate blocks only unexpired duplicate operation receipts', async () => {
  let capturedFilter
  const repository = new CartRepository({
    collection: () => ({
      async findOneAndUpdate(filter) {
        capturedFilter = filter
        return null
      },
    }),
  })
  const now = new Date('2026-11-09T00:00:00.000Z')
  await repository.saveMergeIfRevisionMatches('uid-1', 2, [], [{ operationId: 'op-1' }], undefined, now)
  const guard = capturedFilter.recentOperations.$not.$elemMatch
  assert.equal(guard.operationId, 'op-1')
  assert.deepEqual(guard.$or, [
    { expiresAt: { $gt: now } },
    { expiresAt: { $exists: false } },
    { expiresAt: null },
  ])
})
