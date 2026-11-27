import { randomBytes } from 'node:crypto'
import { ObjectId } from 'mongodb'
import { resolveMongoTestConfig, TEST_DATABASE_NAME } from '../src/config/mongoTestConfig.js'
import * as productModel from '../src/models/productModel.js'
import * as categoryModel from '../src/models/categoryModel.js'

export const FIXTURE_RUN_ID_PATTERN = /^[a-f0-9]{32}$/

export function resolveFixtureTarget(env = process.env) {
  const config = resolveMongoTestConfig(env)
  let username
  try {
    username = decodeURIComponent(new URL(config.uri).username)
  } catch {
    throw new Error('The validated MongoDB test username could not be decoded.')
  }
  if (username !== 'jojohub_test_user') {
    throw new Error('The MongoDB test URI must use the dedicated test database user.')
  }
  if (config.databaseName !== TEST_DATABASE_NAME ||
    config.host !== env.MONGODB_TEST_EXPECTED_HOST ||
    env.MONGODB_DATABASE === TEST_DATABASE_NAME) {
    throw new Error('The MongoDB test target does not match the approved isolated database.')
  }
  return Object.freeze({ ...config, username })
}

export function assertFixtureTargetUnchanged(expected, env = process.env) {
  const current = resolveFixtureTarget(env)
  if (current.uri !== expected.uri ||
    current.databaseName !== expected.databaseName ||
    current.host !== expected.host ||
    current.username !== expected.username) {
    throw new Error('The validated MongoDB test target changed during the fixture operation.')
  }
  return current
}

export function validateFixturePrivileges(status, expectedUsername) {
  const authInfo = status?.authInfo || {}
  const users = authInfo.authenticatedUsers || []
  const roles = authInfo.authenticatedUserRoles || []
  const privileges = authInfo.authenticatedUserPrivileges || []
  const authenticated = users.some((user) =>
    user.user === expectedUsername && user.db === 'admin')
  const roleIsRestricted = roles.length === 1 &&
    roles[0].role === 'readWrite' &&
    roles[0].db === TEST_DATABASE_NAME
  const resourcesAreRestricted = privileges.length > 0 &&
    privileges.every((privilege) => privilege.resource?.db === TEST_DATABASE_NAME)
  if (!authenticated || !roleIsRestricted || !resourcesAreRestricted) {
    throw new Error('MongoDB authenticated identity or effective privileges are not restricted to jojohub_test.')
  }
}

export async function runValidatedDbOperation(db, target, operation, env = process.env) {
  assertFixtureTargetUnchanged(target, env)
  if (db.databaseName !== TEST_DATABASE_NAME) {
    throw new Error('Refusing to operate on a database other than jojohub_test.')
  }
  return operation()
}

export function safeFixtureError(error) {
  const message = typeof error?.message === 'string'
    ? error.message
      .replace(/mongodb(?:\+srv)?:\/\/[^\s"'`]+/gi, '[redacted MongoDB URI]')
      .replace(/\b(password|token|secret)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    : 'Unexpected sandbox fixture error.'
  return `${error?.name || 'Error'}: ${message}`
}

export async function assertFixtureWritePrivileges(db, target, env = process.env) {
  assertFixtureTargetUnchanged(target, env)
  if (db.databaseName !== TEST_DATABASE_NAME) {
    throw new Error('Refusing to verify privileges on a database other than jojohub_test.')
  }
  const status = await db.command({ connectionStatus: 1, showPrivileges: true })
  validateFixturePrivileges(status, target.username)
}

function verificationEvidence(runId, evidenceName) {
  return {
    status: 'verified',
    sourceRef: `https://example.test/phase-9-5a/${runId}/${evidenceName}`,
    verificationMethod: 'admin-attestation-v1',
    verifiedBy: 'sandbox-fixture',
    verifiedAt: new Date('2026-11-06T00:00:00.000Z'),
  }
}

function option({ id, label, runId, stockQuantity, priceOverrideKobo }) {
  return {
    id,
    label,
    status: 'active',
    stockTrackingMode: 'tracked',
    stockQuantity,
    ...(priceOverrideKobo == null ? {} : {
      priceOverrideKobo,
      priceVerification: verificationEvidence(runId, `option-${id}`),
    }),
  }
}

export function buildCatalogFixtureDocuments(runId = randomBytes(16).toString('hex')) {
  if (!FIXTURE_RUN_ID_PATTERN.test(runId)) {
    throw new Error('A fixture run ID must be 32 lowercase hexadecimal characters.')
  }
  const categoryWithProductsId = new ObjectId()
  const emptyCategoryId = new ObjectId()
  const categoryWithProducts = {
    _id: categoryWithProductsId,
    name: `Sandbox Fixture ${runId} Catalogue`,
    slug: `sandbox-fixture-${runId}-catalogue`,
    subcategories: [],
    sandboxFixtureRunId: runId,
  }
  const emptyCategory = {
    _id: emptyCategoryId,
    name: `Sandbox Fixture ${runId} Empty`,
    slug: `sandbox-fixture-${runId}-empty`,
    subcategories: [],
    sandboxFixtureRunId: runId,
  }
  const createdAt = new Date('2026-11-06T00:00:00.000Z')
  const priceEvidence = verificationEvidence(runId, 'base-price')
  const availabilityEvidence = verificationEvidence(runId, 'availability')
  const common = {
    categoryId: categoryWithProductsId,
    category: categoryWithProducts.name,
    categorySlug: categoryWithProducts.slug,
    description: 'Synthetic catalogue fixture for isolated JOJO HUB integration testing.',
    baseCurrency: 'NGN',
    priceKobo: 125000,
    priceVerification: priceEvidence,
    images: [{
      url: '/products/catalog-sandbox-fixture.svg',
      altText: 'Synthetic catalogue test product',
      order: 0,
      primary: true,
    }],
    availability: availabilityEvidence,
    createdBy: 'sandbox-fixture',
    updatedBy: 'sandbox-fixture',
    revision: 1,
    createdAt,
    updatedAt: createdAt,
    publishedAt: createdAt,
    verificationStatus: 'verified',
    tags: ['phase-9-5a-fixture', runId],
  }
  const makeProduct = (key, overrides = {}) => {
    const id = `fixture-${runId}-${key}`
    const result = productModel.validate({
      ...common,
      id,
      slug: `sandbox-fixture-${runId}-${key}`,
      name: `Sandbox Fixture ${runId} ${key.replaceAll('-', ' ')}`,
      status: 'published',
      inventory: { trackingMode: 'tracked', quantity: 3 },
      _id: new ObjectId(),
      ...overrides,
    })
    if (!result.valid) {
      throw new Error(`Fixture product "${key}" failed canonical validation: ${result.errors.join('; ')}`)
    }
    return result.value
  }

  const products = [
    makeProduct('in-stock', {
      inventory: { trackingMode: 'tracked', quantity: 4 },
    }),
    makeProduct('out-of-stock', {
      inventory: { trackingMode: 'tracked', quantity: 0 },
    }),
    makeProduct('multiple-variants', {
      variants: [
        {
          id: 'fixture-color',
          name: 'Color',
          required: true,
          status: 'active',
          options: [
            option({ id: 'fixture-red', label: 'Red', runId, stockQuantity: 2 }),
            option({ id: 'fixture-blue', label: 'Blue', runId, stockQuantity: 1 }),
          ],
        },
        {
          id: 'fixture-size',
          name: 'Size',
          required: true,
          status: 'active',
          options: [
            option({ id: 'fixture-small', label: 'Small', runId, stockQuantity: 1 }),
            option({ id: 'fixture-large', label: 'Large', runId, stockQuantity: 1 }),
          ],
        },
      ],
    }),
    makeProduct('variant-pricing', {
      variants: [{
        id: 'fixture-size',
        name: 'Size',
        required: true,
        status: 'active',
        options: [
          option({ id: 'fixture-standard', label: 'Standard', runId, stockQuantity: 2 }),
          option({
            id: 'fixture-premium',
            label: 'Premium',
            runId,
            stockQuantity: 1,
            priceOverrideKobo: 175000,
          }),
        ],
      }],
    }),
    makeProduct('unavailable-variant', {
      variants: [{
        id: 'fixture-size',
        name: 'Size',
        required: true,
        status: 'active',
        options: [
          option({ id: 'fixture-available', label: 'Available', runId, stockQuantity: 1 }),
          option({ id: 'fixture-sold-out', label: 'Sold out', runId, stockQuantity: 0 }),
        ],
      }],
    }),
    makeProduct('draft', {
      status: 'draft',
      publishedAt: null,
    }),
  ]

  const categories = [categoryWithProducts, emptyCategory].map((category) => {
    const result = categoryModel.validate(category)
    if (!result.valid) {
      throw new Error(`Fixture category failed canonical validation: ${result.errors.join('; ')}`)
    }
    return result.value
  })

  return { runId, categories, products }
}
