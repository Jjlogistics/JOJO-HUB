import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CatalogError,
  archiveCatalogProduct,
  createCatalogDraft,
  listAdminCatalogRecords,
  publishCatalogProduct,
  updateCatalogProduct,
} from '../src/catalogDomain.js'

const now = new Date('2026-10-10T12:00:00.000Z')
const admin = { uid: 'server-authorized-admin', token: { catalogAdmin: true } }
const customer = { uid: 'ordinary-customer', token: { catalogAdmin: false } }

function repository(seed = {}) {
  const records = new Map(Object.entries(seed))
  return {
    records,
    async getProduct(id) { return records.get(id) || null },
    async createProduct(id, product) {
      if (records.has(id)) throw Object.assign(new Error('exists'), { code: 'already-exists' })
      records.set(id, structuredClone(product))
    },
    async updateProduct(id, changes, _previousSlug, expected) {
      const current = records.get(id)
      const revision = Number.isSafeInteger(current?.revision) ? current.revision : 0
      if (revision !== expected?.revision || current?.status !== expected?.status) {
        throw new CatalogError('aborted', 'Product changed while this request was being processed. Reload and retry.')
      }
      records.set(id, { ...records.get(id), ...structuredClone(changes) })
    },
  }
}

function publishableInput(overrides = {}) {
  return {
    slug: 'rose-bouquet',
    name: 'Rose bouquet',
    description: 'A description backed by approved product information.',
    category: 'Flowers',
    images: [{ url: '/products/classic-rose-bouquet.svg', altText: 'Red rose bouquet' }],
    baseCurrency: 'NGN',
    priceKobo: 250000,
    priceEvidenceRef: 'https://supplier.example/products/rose',
    priceEvidenceReviewed: true,
    availabilityEvidenceRef: 'https://supplier.example/inventory/rose',
    availabilityEvidenceReviewed: true,
    inventory: { trackingMode: 'tracked', quantity: 8 },
    variants: [],
    ...overrides,
  }
}

async function makePublishableRecord(repo, input = publishableInput()) {
  await createCatalogDraft({ auth: admin, data: { id: 'rose-01', product: input }, repository: repo, now })
  return repo.getProduct('rose-01')
}

test('rejects missing authentication and users without the custom claim', async () => {
  const repo = repository()
  await assert.rejects(createCatalogDraft({ auth: null, data: { id: 'item', product: {} }, repository: repo, now }), (error) => error.code === 'unauthenticated')
  await assert.rejects(createCatalogDraft({ auth: customer, data: { id: 'item', product: {} }, repository: repo, now }), (error) => error.code === 'permission-denied')
  assert.equal(repo.records.size, 0)
})

test('validates identifiers, slugs, integer kobo and safe image references', async () => {
  for (const [id, product] of [
    ['bad id', {}],
    ['item-1', { slug: 'Upper-case' }],
    ['item-2', { priceKobo: -10 }],
    ['item-3', { priceKobo: 12.5 }],
    ['item-4', { images: [{ url: 'http://insecure.example/item.png', altText: 'Image' }] }],
  ]) {
    await assert.rejects(createCatalogDraft({ auth: admin, data: { id, product }, repository: repository(), now }), (error) => error.code === 'invalid-argument')
  }
})

test('refuses direct attempts to set server audit or verification fields', async () => {
  for (const product of [
    { createdBy: 'attacker' },
    { updatedAt: now },
    { priceVerification: { status: 'verified', verifiedBy: 'attacker', verifiedAt: now } },
    { availability: { status: 'verified', verifiedBy: 'attacker' } },
    { status: 'published' },
  ]) {
    await assert.rejects(createCatalogDraft({ auth: admin, data: { id: 'item-1', product }, repository: repository(), now }), (error) => error.code === 'invalid-argument')
  }
})

test('does not verify price or availability without operator evidence references', async () => {
  const repo = repository()
  const unverified = publishableInput()
  delete unverified.priceKobo
  delete unverified.priceEvidenceRef
  delete unverified.priceEvidenceReviewed
  delete unverified.availabilityEvidenceRef
  delete unverified.availabilityEvidenceReviewed
  delete unverified.inventory
  await makePublishableRecord(repo, unverified)
  const saved = await repo.getProduct('rose-01')
  assert.equal(saved.priceVerification.status, 'unverified')
  assert.equal(saved.availability.status, 'unverified')
  await assert.rejects(publishCatalogProduct({ auth: admin, data: { id: 'rose-01' }, repository: repo, now }), (error) => error.code === 'failed-precondition' || error.code === 'invalid-argument')
})

test('rejects negative prices, malformed variants and duplicate variant IDs', async () => {
  const baseVariant = { id: 'size-small', name: 'Size', priceOverrideKobo: null, sku: 'R-S', stockTrackingMode: 'untracked', stockQuantity: null, status: 'active' }
  for (const variants of [
    [{ ...baseVariant, id: 'bad id' }],
    [baseVariant, baseVariant],
    [{ ...baseVariant, priceOverrideKobo: -5, priceEvidenceRef: 'https://supplier.example/price' }],
    [{ ...baseVariant, priceOverrideKobo: 500, priceEvidenceRef: undefined }],
  ]) {
    await assert.rejects(createCatalogDraft({ auth: admin, data: { id: 'item-1', product: { variants } }, repository: repository(), now }), (error) => error.code === 'invalid-argument')
  }
})

test('creates a draft with server identity and timestamps, then publishes only after validation', async () => {
  const repo = repository()
  const draft = await createCatalogDraft({ auth: admin, data: { id: 'rose-01', product: publishableInput() }, repository: repo, now })
  const saved = await repo.getProduct('rose-01')
  assert.deepEqual(draft, { id: 'rose-01', status: 'draft' })
  assert.equal(saved.createdBy, admin.uid)
  assert.equal(saved.updatedBy, admin.uid)
  assert.equal(saved.createdAt.getTime(), now.getTime())
  assert.equal(saved.priceVerification.verifiedBy, admin.uid)
  assert.equal(saved.availability.verifiedBy, admin.uid)
  assert.equal(saved.status, 'draft')
  assert.equal(saved.priceVerification.verificationMethod, 'admin-attestation-v1')
  assert.equal(saved.revision, 1)

  const result = await publishCatalogProduct({ auth: admin, data: { id: 'rose-01' }, repository: repo, now })
  assert.deepEqual(result, { id: 'rose-01', status: 'published' })
  assert.equal((await repo.getProduct('rose-01')).status, 'published')
})

test('validates edits and refuses attempts to forge audit fields or change price without evidence', async () => {
  const repo = repository()
  await makePublishableRecord(repo)
  const safeChange = await updateCatalogProduct({ auth: admin, data: { id: 'rose-01', product: { name: 'Updated rose bouquet' } }, repository: repo, now })
  assert.equal(safeChange.status, 'draft')
  assert.equal((await repo.getProduct('rose-01')).updatedBy, admin.uid)
  await assert.rejects(updateCatalogProduct({ auth: admin, data: { id: 'rose-01', product: { priceKobo: 300000 } }, repository: repo, now }), (error) => error.code === 'invalid-argument')
  await assert.rejects(updateCatalogProduct({ auth: admin, data: { id: 'rose-01', product: { priceKobo: 300000, priceEvidenceRef: 'https://supplier.example/price' } }, repository: repo, now }), (error) => error.code === 'invalid-argument')
  await assert.rejects(updateCatalogProduct({ auth: admin, data: { id: 'rose-01', product: { createdBy: 'forged' } }, repository: repo, now }), (error) => error.code === 'invalid-argument')
})

test('archives records without deleting them and rejects missing products', async () => {
  const repo = repository()
  await makePublishableRecord(repo)
  assert.deepEqual(await archiveCatalogProduct({ auth: admin, data: { id: 'rose-01' }, repository: repo, now }), { id: 'rose-01', status: 'archived' })
  assert.equal((await repo.getProduct('rose-01')).status, 'archived')
  await assert.rejects(archiveCatalogProduct({ auth: admin, data: { id: 'missing' }, repository: repo, now }), (error) => error instanceof CatalogError && error.code === 'not-found')
})

test('evidence references alone do not mark price or inventory verified', async () => {
  const repo = repository()
  await assert.rejects(createCatalogDraft({
    auth: admin,
    data: { id: 'rose-01', product: publishableInput({ priceEvidenceReviewed: false }) },
    repository: repo,
    now,
  }), (error) => error.code === 'invalid-argument')
  await assert.rejects(createCatalogDraft({
    auth: admin,
    data: { id: 'rose-01', product: publishableInput({ availabilityEvidenceReviewed: false }) },
    repository: repo,
    now,
  }), (error) => error.code === 'invalid-argument')
  await makePublishableRecord(repo)
  const stale = await repo.getProduct('rose-01')
  await updateCatalogProduct({ auth: admin, data: { id: 'rose-01', product: { name: 'Latest name' } }, repository: repo, now: new Date(now.getTime() + 1) })
  await assert.rejects(repo.updateProduct('rose-01', { name: 'Stale write' }, stale.slug, { revision: stale.revision, status: stale.status }), (error) => error.code === 'aborted')
})

test('requires a current admin claim before returning catalog records', async () => {
  const repo = repository()
  await makePublishableRecord(repo)
  repo.listProducts = async () => [...repo.records.values()]
  await assert.rejects(listAdminCatalogRecords({ auth: customer, repository: repo }), (error) => error.code === 'permission-denied')
  const results = await listAdminCatalogRecords({ auth: admin, repository: repo })
  assert.equal(results.length, 1)
  assert.equal(results[0].status, 'draft')
})
