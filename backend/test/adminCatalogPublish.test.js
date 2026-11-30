import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAdminCatalogController } from '../src/controllers/adminCatalogController.js'

function mockResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
}

function fakeRepository(existing) {
  const calls = { updateById: [], create: [] }
  return {
    calls,
    async findAdminByIdentifier() { return existing },
    async updateById(id, changes) {
      calls.updateById.push({ id, changes })
      return { ...existing, ...changes }
    },
    async create(doc) {
      calls.create.push(doc)
      return doc
    },
    collection: { async countDocuments() { return 0 } },
  }
}

const VERIFIED = {
  _id: 'prod-1',
  id: 'prod-1',
  name: 'Verified Product',
  status: 'draft',
  verificationStatus: 'verified',
}

const UNVERIFIED = { ...VERIFIED, verificationStatus: 'unverified' }

test('setStatus rejects publishing an unverified product', async () => {
  const repo = fakeRepository(UNVERIFIED)
  const controller = createAdminCatalogController(repo)
  const res = mockResponse()
  await controller.setStatus({ params: { id: 'prod-1' }, body: { status: 'published' }, firebaseIdentity: { uid: 'u1' } }, res)
  assert.equal(res.statusCode, 409)
  assert.equal(res.body.error.code, 'PRODUCT_NOT_VERIFIED')
  assert.equal(repo.calls.updateById.length, 0)
})

test('setStatus publishes a verified product', async () => {
  const repo = fakeRepository(VERIFIED)
  const controller = createAdminCatalogController(repo)
  const res = mockResponse()
  await controller.setStatus({ params: { id: 'prod-1' }, body: { status: 'published' }, firebaseIdentity: { uid: 'u1' } }, res)
  assert.equal(res.statusCode, 200)
  assert.equal(repo.calls.updateById.length, 1)
  assert.equal(repo.calls.updateById[0].changes.status, 'published')
})

test('createProduct rejects published status without verified verificationStatus', async () => {
  const repo = fakeRepository(null)
  const controller = createAdminCatalogController(repo)
  const res = mockResponse()
  await controller.createProduct({
    body: { name: 'X', slug: 'x', status: 'published', verificationStatus: 'unverified' },
    firebaseIdentity: { uid: 'u1' },
  }, res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'PRODUCT_NOT_VERIFIED')
  assert.equal(repo.calls.create.length, 0)
})

test('createProduct allows published status once verificationStatus is verified', async () => {
  const repo = fakeRepository(null)
  const controller = createAdminCatalogController(repo)
  const res = mockResponse()
  await controller.createProduct({
    body: { name: 'X', slug: 'x', status: 'published', verificationStatus: 'verified' },
    firebaseIdentity: { uid: 'u1' },
  }, res)
  assert.equal(res.statusCode, 201)
  assert.equal(repo.calls.create.length, 1)
})