import test from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { createAdminCategoryController } from '../src/controllers/adminCategoryController.js'

function mockResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }
}

// A repository stub that records the exact update document passed to
// updateOne, so the operator (not just the payload) can be asserted.
function createRecordingRepository(existing) {
  const state = { updateFilter: null, updateDoc: null }
  const collection = {
    async findOne(filter) {
      if (state.updateDoc) return { _id: filter._id, ...existing, ...(state.updateDoc.$set || {}) }
      return { _id: filter._id, ...existing }
    },
    async updateOne(filter, update) {
      state.updateFilter = filter
      state.updateDoc = update
      return { matchedCount: 1, modifiedCount: 1 }
    },
  }
  return { repository: { collection }, state }
}

test('category update uses the $set operator', async () => {
  const id = new ObjectId()
  const { repository, state } = createRecordingRepository({
    name: 'Old name',
    slug: 'old-name',
    enabled: true,
    archived: false,
    order: 0,
  })
  const controller = createAdminCategoryController({ categoryRepository: repository })

  const res = mockResponse()
  await controller.update(
    {
      params: { id: id.toHexString() },
      body: { name: 'New name' },
      admin: { id: 'a1', email: 'a@b.c' },
      ip: '127.0.0.1',
      get: () => 'test',
    },
    res,
  )

  assert.ok(state.updateDoc, 'updateOne must have been called')
  assert.ok(
    Object.prototype.hasOwnProperty.call(state.updateDoc, '$set'),
    'update document must use the $set operator',
  )
  assert.equal(
    Object.prototype.hasOwnProperty.call(state.updateDoc, ''),
    false,
    'update document must not contain an empty-string operator key',
  )
  assert.equal(state.updateDoc.$set.name, 'New name')
})

test('category delete (archive) uses the $set operator', async () => {
  const id = new ObjectId()
  const { repository, state } = createRecordingRepository({
    name: 'Cat',
    slug: 'cat',
    enabled: true,
    archived: false,
    order: 0,
  })
  const controller = createAdminCategoryController({ categoryRepository: repository })

  const res = mockResponse()
  await controller.delete(
    {
      params: { id: id.toHexString() },
      admin: { id: 'a1', email: 'a@b.c' },
      ip: '127.0.0.1',
      get: () => 'test',
    },
    res,
  )

  assert.ok(state.updateDoc, 'updateOne must have been called')
  assert.ok(
    Object.prototype.hasOwnProperty.call(state.updateDoc, '$set'),
    'archive update must use the $set operator',
  )
  assert.equal(state.updateDoc.$set.archived, true)
  assert.equal(state.updateDoc.$set.enabled, false)
})