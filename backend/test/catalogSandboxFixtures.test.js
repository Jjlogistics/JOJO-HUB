import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as productModel from '../src/models/productModel.js'
import {
  buildCatalogFixtureDocuments,
  resolveFixtureTarget,
  safeFixtureError,
  validateFixturePrivileges,
} from '../scripts/catalogSandboxFixtureTools.js'

const runId = 'a'.repeat(32)
const safeEnv = {
  MONGODB_URI: 'mongodb+srv://dev-user:dev-secret@other.example.test/jojohub_dev',
  MONGODB_DATABASE: 'jojohub_dev',
  MONGODB_URI_TEST: process.env.MONGODB_URI_TEST ?? 'mongodb://ci_test:test@fake.example.invalid/jojohub_test',
  MONGODB_DATABASE_TEST: 'jojohub_test',
  MONGODB_TEST_EXPECTED_HOST: process.env.MONGODB_TEST_EXPECTED_HOST ?? 'fake.example.invalid',
}

const testUsername = decodeURIComponent(new URL(safeEnv.MONGODB_URI_TEST).username)

test('sandbox fixture builders produce two categories and six canonical products', () => {
  const fixtures = buildCatalogFixtureDocuments(runId)
  assert.equal(fixtures.categories.length, 2)
  assert.equal(fixtures.products.length, 6)
  assert.equal(fixtures.categories[0].sandboxFixtureRunId, runId)
  assert.equal(fixtures.categories[1].sandboxFixtureRunId, runId)
  assert.equal(fixtures.categories[0].slug.startsWith(`sandbox-fixture-${runId}-`), true)
  assert.equal(fixtures.categories[1].slug.startsWith(`sandbox-fixture-${runId}-`), true)
  assert.ok(fixtures.products.every((product) => productModel.validate(product).valid))

  const byTag = (key) => fixtures.products.find((product) => product.id.endsWith(`-${key}`))
  assert.equal(byTag('in-stock').inventory.quantity, 4)
  assert.equal(byTag('out-of-stock').inventory.quantity, 0)
  assert.equal(byTag('multiple-variants').variants.length, 2)
  assert.equal(
    byTag('variant-pricing').variants[0].options[1].priceOverrideKobo,
    175000,
  )
  assert.equal(
    byTag('unavailable-variant').variants[0].options[1].stockQuantity,
    0,
  )
  assert.equal(byTag('draft').status, 'draft')
})

test('sandbox fixture public projections exclude private evidence and never expose drafts', () => {
  const { products } = buildCatalogFixtureDocuments(runId)
  const published = products.filter((product) => product.status === 'published')
  const projections = published.map(productModel.toPublicProductProjection)
  assert.ok(projections.every(Boolean))
  for (const product of projections) {
    assert.equal(product.catalogProjectionVersion, 1)
    assert.equal(Object.hasOwn(product, 'inventory'), false)
    assert.equal(Object.hasOwn(product, 'availability'), false)
    assert.equal(Object.hasOwn(product, 'priceVerification'), false)
    assert.equal(Object.hasOwn(product, 'tags'), false)
    assert.equal(Object.hasOwn(product.variants[0]?.options?.[0] || {}, 'sku'), false)
    assert.equal(Object.hasOwn(product.variants[0]?.options?.[0] || {}, 'priceVerification'), false)
  }
  assert.equal(productModel.toPublicProductProjection(products.find((product) => product.status === 'draft')), null)
  assert.equal(
    projections.find((product) => product.slug.endsWith('-out-of-stock')).catalogAvailability.status,
    'out-of-stock',
  )
  assert.equal(
    projections.find((product) => product.slug.endsWith('-unavailable-variant'))
      .variants[0].options[1].available,
    false,
  )
})

test('sandbox fixture target requires the exact test user, host, and database', () => {
  const target = resolveFixtureTarget(safeEnv)
  assert.equal(target.username, testUsername)
  assert.equal(target.databaseName, 'jojohub_test')
  assert.equal(target.host, safeEnv.MONGODB_TEST_EXPECTED_HOST)
  assert.throws(() => resolveFixtureTarget({
    ...safeEnv,
    MONGODB_DATABASE_TEST: 'jojohub_dev',
  }))
  assert.throws(() => resolveFixtureTarget({
    ...safeEnv,
    MONGODB_TEST_EXPECTED_HOST: 'other.example.test',
  }))
  assert.throws(() => resolveFixtureTarget({
    ...safeEnv,
    MONGODB_URI_TEST: safeEnv.MONGODB_URI,
  }))
})

test('sandbox fixture privilege check accepts only the dedicated readWrite role', () => {
  const validStatus = {
    authInfo: {
      authenticatedUsers: [{ user: testUsername, db: 'admin' }],
      authenticatedUserRoles: [{ role: 'readWrite', db: 'jojohub_test' }],
      authenticatedUserPrivileges: [{
        resource: { db: 'jojohub_test', collection: '' },
        actions: ['find', 'insert', 'update', 'remove'],
      }],
    },
  }
  assert.doesNotThrow(() => validateFixturePrivileges(validStatus, testUsername))
  assert.throws(() => validateFixturePrivileges({
    ...validStatus,
    authInfo: {
      ...validStatus.authInfo,
      authenticatedUserRoles: [{ role: 'readWrite', db: 'admin' }],
    },
  }, testUsername))
  assert.throws(() => validateFixturePrivileges({
    ...validStatus,
    authInfo: {
      ...validStatus.authInfo,
      authenticatedUserPrivileges: [{
        resource: { db: 'admin', collection: '' },
        actions: ['find'],
      }],
    },
  }, testUsername))
})

test('sandbox fixture error formatting redacts MongoDB credentials', () => {
  const message = safeFixtureError(new Error(
    'Mongo failed: mongodb+srv://fixture-user:fixture-not-secret@host.example.test/db',
  ))
  assert.equal(message.includes('fixture-not-secret'), false)
  assert.equal(message.includes('fixture-user'), false)
  assert.match(message, /\[redacted MongoDB URI\]/)
})
