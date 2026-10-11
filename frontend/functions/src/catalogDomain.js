const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const LOCAL_IMAGE_PATTERN = /^\/(?:products|special-delivery)\/[A-Za-z0-9_-]+\.(?:png|jpe?g|webp|svg)$/i
const ALLOWED_INPUT_FIELDS = new Set([
  'slug', 'name', 'description', 'category', 'subcategory', 'images',
  'baseCurrency', 'priceKobo', 'priceEvidenceRef', 'priceEvidenceReviewed',
  'availabilityEvidenceRef', 'availabilityEvidenceReviewed',
  'variants', 'sku', 'inventory',
])
const ALLOWED_VARIANT_FIELDS = new Set([
  'id', 'name', 'priceOverrideKobo', 'priceEvidenceRef', 'priceEvidenceReviewed', 'sku',
  'stockTrackingMode', 'stockQuantity', 'status',
])

export class CatalogError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'CatalogError'
    this.code = code
  }
}

function fail(message) {
  throw new CatalogError('invalid-argument', message)
}

function assertAdmin(auth) {
  if (!auth?.uid) throw new CatalogError('unauthenticated', 'Sign in is required.')
  if (auth.token?.catalogAdmin !== true) {
    throw new CatalogError('permission-denied', 'Catalog administrator access is required.')
  }
}

function assertPlainObject(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${name} must be an object.`)
}

function assertOnlyFields(value, allowed, name) {
  const unexpected = Object.keys(value).find((key) => !allowed.has(key))
  if (unexpected) fail(`${name} contains a field that is not editable.`)
}

function assertText(value, name, { required = false, max = 5000 } = {}) {
  if (typeof value !== 'string' || (required && !value.trim()) || value.length > max) {
    fail(`${name} is invalid.`)
  }
  return value.trim()
}

function assertKobo(value, name, { nullable = false } = {}) {
  if (nullable && value === null) return null
  if (!Number.isSafeInteger(value) || value <= 0) fail(`${name} must be a positive integer number of kobo.`)
  return value
}

function assertEvidenceRef(value, name, { required = false } = {}) {
  if (value == null || value === '') {
    if (required) fail(`${name} must identify the source used for verification.`)
    return null
  }
  const result = assertText(value, name, { max: 500 })
  if (!/^(https:\/\/\S+|[A-Za-z0-9][A-Za-z0-9._:/#?=&%-]{2,499})$/.test(result)) {
    fail(`${name} must be a URL or stable source reference.`)
  }
  return result
}

function validTimestamp(value) {
  if (value instanceof Date) return Number.isFinite(value.getTime())
  if (typeof value === 'string') return Number.isFinite(Date.parse(value))
  if (typeof value?.toDate === 'function') {
    try { return value.toDate() instanceof Date && Number.isFinite(value.toDate().getTime()) } catch { return false }
  }
  return false
}

function validImageUrl(url) {
  return typeof url === 'string' && (LOCAL_IMAGE_PATTERN.test(url) || /^https:\/\/[^\s]+$/i.test(url))
}

function normalizeImages(images) {
  if (!Array.isArray(images) || images.length > 12) fail('Images must be a list of up to 12 safe references.')
  return images.map((image) => {
    assertPlainObject(image, 'Image')
    assertOnlyFields(image, new Set(['url', 'altText']), 'Image')
    if (!validImageUrl(image.url)) fail('Image references must be local public assets or HTTPS URLs.')
    return { url: image.url, altText: assertText(image.altText, 'Image alt text', { required: true, max: 250 }) }
  })
}

function normalizeInventory(inventory) {
  assertPlainObject(inventory, 'Inventory')
  assertOnlyFields(inventory, new Set(['trackingMode', 'quantity']), 'Inventory')
  if (!['tracked', 'untracked'].includes(inventory.trackingMode)) fail('Inventory tracking mode is invalid.')
  if (inventory.trackingMode === 'tracked' && (!Number.isSafeInteger(inventory.quantity) || inventory.quantity < 0)) {
    fail('Tracked inventory quantity must be a non-negative integer.')
  }
  if (inventory.trackingMode === 'untracked' && inventory.quantity != null) fail('Untracked inventory quantity must be null.')
  return { trackingMode: inventory.trackingMode, quantity: inventory.trackingMode === 'tracked' ? inventory.quantity : null }
}

function normalizeVariants(variants, uid, now) {
  if (!Array.isArray(variants) || variants.length > 100) fail('Variants must be a list of no more than 100 entries.')
  const ids = new Set()
  return variants.map((variant) => {
    assertPlainObject(variant, 'Variant')
    assertOnlyFields(variant, ALLOWED_VARIANT_FIELDS, 'Variant')
    if (typeof variant.id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(variant.id)) fail('Variant identifier is invalid.')
    if (ids.has(variant.id)) fail('Variant identifiers must be unique.')
    ids.add(variant.id)
    if (!['active', 'inactive'].includes(variant.status)) fail('Variant status is invalid.')
    const name = assertText(variant.name, 'Variant name', { required: true, max: 100 })
    const result = {
      id: variant.id,
      name,
      sku: variant.sku == null ? null : assertText(variant.sku, 'Variant SKU', { max: 100 }),
      stockTrackingMode: variant.stockTrackingMode,
      stockQuantity: variant.stockQuantity,
      status: variant.status,
    }
    if (!['tracked', 'untracked'].includes(result.stockTrackingMode)) fail('Variant stock tracking mode is invalid.')
    if (result.stockTrackingMode === 'tracked' && (!Number.isSafeInteger(result.stockQuantity) || result.stockQuantity < 0)) fail('Tracked variant stock must be a non-negative integer.')
    if (result.stockTrackingMode === 'untracked' && result.stockQuantity != null) fail('Untracked variant stock must be null.')

    if (variant.priceOverrideKobo != null) {
      result.priceOverrideKobo = assertKobo(variant.priceOverrideKobo, 'Variant price')
      const sourceRef = assertEvidenceRef(variant.priceEvidenceRef, 'Variant price evidence', { required: true })
      if (variant.priceEvidenceReviewed !== true) fail('A catalog administrator must confirm they reviewed the variant price source.')
      result.priceVerification = { status: 'verified', sourceRef, verificationMethod: 'admin-attestation-v1', verifiedBy: uid, verifiedAt: now }
    } else {
      if (variant.priceEvidenceRef != null || variant.priceEvidenceReviewed === true) fail('Variant price evidence requires a price override.')
      result.priceOverrideKobo = null
      result.priceVerification = { status: 'unverified', sourceRef: null, verificationMethod: null, verifiedBy: null, verifiedAt: null }
    }
    return result
  })
}

function normalizeEditable(input, previous, uid, now, { creating = false } = {}) {
  assertPlainObject(input, 'Product')
  assertOnlyFields(input, ALLOWED_INPUT_FIELDS, 'Product')
  const next = { ...(previous || {}) }

  if (creating) {
    next.slug = ''
    next.name = ''
    next.description = ''
    next.category = ''
    next.subcategory = ''
    next.images = []
    next.baseCurrency = 'NGN'
    next.priceKobo = null
    next.priceVerification = { status: 'unverified', sourceRef: null, verificationMethod: null, verifiedBy: null, verifiedAt: null }
    next.variants = []
    next.sku = ''
    next.inventory = { trackingMode: 'untracked', quantity: null }
    next.availability = { status: 'unverified', sourceRef: null, verificationMethod: null, verifiedBy: null, verifiedAt: null }
  }

  if ('slug' in input) next.slug = assertText(input.slug, 'Product slug', { max: 180 })
  if (next.slug && !SLUG_PATTERN.test(next.slug)) fail('Product slug must be lowercase words separated by hyphens.')
  if ('name' in input) next.name = assertText(input.name, 'Product name', { max: 200 })
  if ('description' in input) next.description = assertText(input.description, 'Product description', { max: 5000 })
  if ('category' in input) next.category = assertText(input.category, 'Product category', { max: 100 })
  if ('subcategory' in input) next.subcategory = input.subcategory === null ? null : assertText(input.subcategory, 'Product subcategory', { max: 100 })
  if ('images' in input) next.images = normalizeImages(input.images)
  if ('baseCurrency' in input && input.baseCurrency !== 'NGN') fail('Production catalog currency must be NGN.')
  next.baseCurrency = 'NGN'
  if ('sku' in input) next.sku = input.sku === null ? null : assertText(input.sku, 'Product SKU', { max: 100 })

  if ('priceKobo' in input || 'priceEvidenceRef' in input || 'priceEvidenceReviewed' in input) {
    const price = 'priceKobo' in input ? assertKobo(input.priceKobo, 'Product price', { nullable: creating }) : next.priceKobo
    const sourceRef = assertEvidenceRef(input.priceEvidenceRef, 'Price evidence', { required: price != null })
    if (price == null && (sourceRef || input.priceEvidenceReviewed === true)) fail('Price evidence cannot be supplied without a price.')
    if (price != null && input.priceEvidenceReviewed !== true) fail('A catalog administrator must confirm they reviewed the price source.')
    next.priceKobo = price
    next.priceVerification = price == null
      ? { status: 'unverified', sourceRef: null, verificationMethod: null, verifiedBy: null, verifiedAt: null }
      : { status: 'verified', sourceRef, verificationMethod: 'admin-attestation-v1', verifiedBy: uid, verifiedAt: now }
  }

  if ('inventory' in input || 'availabilityEvidenceRef' in input || 'availabilityEvidenceReviewed' in input) {
    const inventory = 'inventory' in input ? normalizeInventory(input.inventory) : next.inventory
    const sourceRef = assertEvidenceRef(input.availabilityEvidenceRef, 'Availability evidence', { required: true })
    if (input.availabilityEvidenceReviewed !== true) fail('A catalog administrator must confirm they reviewed the availability and inventory source.')
    next.inventory = inventory
    next.availability = { status: 'verified', sourceRef, verificationMethod: 'admin-attestation-v1', verifiedBy: uid, verifiedAt: now }
  }
  if ('variants' in input) next.variants = normalizeVariants(input.variants, uid, now)

  return next
}

export function validatePublishableProduct(product) {
  if (!product || typeof product !== 'object') fail('Product record is missing.')
  if (typeof product.id !== 'string' || !ID_PATTERN.test(product.id)) fail('Product identifier is invalid.')
  if (typeof product.createdBy !== 'string' || !product.createdBy || typeof product.updatedBy !== 'string' || !product.updatedBy || !validTimestamp(product.createdAt) || !validTimestamp(product.updatedAt) || !Number.isSafeInteger(product.revision) || product.revision < 1) fail('Product audit information is incomplete.')
  if (typeof product.slug !== 'string' || !SLUG_PATTERN.test(product.slug)) fail('Product slug is invalid.')
  if (typeof product.name !== 'string' || !product.name.trim() || product.name.length > 200) fail('A product name is required.')
  if (typeof product.description !== 'string' || !product.description.trim() || product.description.length > 5000) fail('A product description is required.')
  if (typeof product.category !== 'string' || !product.category.trim() || product.category.length > 100) fail('A product category is required.')
  if (!Array.isArray(product.images) || product.images.length === 0) fail('At least one image with alt text is required.')
  normalizeImages(product.images)
  if (product.baseCurrency !== 'NGN') fail('Production product prices must use NGN.')
  assertKobo(product.priceKobo, 'Product price')
  if (product.priceVerification?.status !== 'verified' || product.priceVerification.verificationMethod !== 'admin-attestation-v1' || !product.priceVerification.sourceRef || !product.priceVerification.verifiedBy || !validTimestamp(product.priceVerification.verifiedAt)) fail('A reviewed price source and administrator attestation are required before publishing.')
  if (product.availability?.status !== 'verified' || product.availability.verificationMethod !== 'admin-attestation-v1' || !product.availability.sourceRef || !product.availability.verifiedBy || !validTimestamp(product.availability.verifiedAt)) fail('A reviewed availability source and administrator attestation are required before publishing.')
  normalizeInventory(product.inventory)
  if (!Array.isArray(product.variants) || product.variants.length > 100) fail('Variants are invalid.')
  const rebuilt = normalizeVariants(product.variants.map((variant) => ({
    id: variant.id,
    name: variant.name,
    priceOverrideKobo: variant.priceOverrideKobo,
    priceEvidenceRef: variant.priceVerification?.sourceRef,
    priceEvidenceReviewed: variant.priceVerification?.verificationMethod === 'admin-attestation-v1',
    sku: variant.sku,
    stockTrackingMode: variant.stockTrackingMode,
    stockQuantity: variant.stockQuantity,
    status: variant.status,
  })), product.updatedBy, product.updatedAt)
  if (rebuilt.length !== product.variants.length) fail('Variants are invalid.')
  product.variants.forEach((variant) => {
    if (variant.priceOverrideKobo != null &&
      (variant.priceVerification?.status !== 'verified' || variant.priceVerification.verificationMethod !== 'admin-attestation-v1' || !variant.priceVerification.sourceRef ||
        !variant.priceVerification.verifiedBy || !validTimestamp(variant.priceVerification.verifiedAt))) {
      fail('Variant price verification information is incomplete.')
    }
  })
  return true
}

export async function createCatalogDraft({ auth, data, repository, now }) {
  assertAdmin(auth)
  assertPlainObject(data, 'Request')
  assertOnlyFields(data, new Set(['id', 'product']), 'Request')
  const id = data?.id
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) fail('Product identifier is invalid.')
  if (await repository.getProduct(id)) throw new CatalogError('already-exists', 'Product identifier is already in use.')
  const product = normalizeEditable(data?.product || {}, null, auth.uid, now, { creating: true })
  product.id = id
  product.status = 'draft'
  product.createdAt = now
  product.updatedAt = now
  product.revision = 1
  product.createdBy = auth.uid
  product.updatedBy = auth.uid
  await repository.createProduct(id, product)
  return { id, status: product.status }
}

export async function updateCatalogProduct({ auth, data, repository, now }) {
  assertAdmin(auth)
  assertPlainObject(data, 'Request')
  assertOnlyFields(data, new Set(['id', 'product']), 'Request')
  const id = data?.id
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) fail('Product identifier is invalid.')
  const current = await repository.getProduct(id)
  if (!current) throw new CatalogError('not-found', 'Product was not found.')
  if (current.status === 'archived') throw new CatalogError('failed-precondition', 'Archived products cannot be edited.')
  assertPlainObject(data.product, 'Product')
  if (Object.keys(data.product).length === 0) fail('At least one product field must be changed.')
  const changes = normalizeEditable(data.product, current, auth.uid, now)
  changes.id = id
  changes.updatedAt = now
  changes.revision = (Number.isSafeInteger(current.revision) ? current.revision : 0) + 1
  changes.updatedBy = auth.uid
  changes.createdAt = current.createdAt
  changes.createdBy = current.createdBy
  changes.status = current.status
  if (current.status === 'published') validatePublishableProduct(changes)
  await repository.updateProduct(id, changes, current.slug, { revision: Number.isSafeInteger(current.revision) ? current.revision : 0, status: current.status })
  return { id, status: changes.status }
}

export async function publishCatalogProduct({ auth, data, repository, now }) {
  assertAdmin(auth)
  assertPlainObject(data, 'Request')
  assertOnlyFields(data, new Set(['id']), 'Request')
  const id = data?.id
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) fail('Product identifier is invalid.')
  const current = await repository.getProduct(id)
  if (!current) throw new CatalogError('not-found', 'Product was not found.')
  if (current.status === 'archived') throw new CatalogError('failed-precondition', 'Archived products cannot be published directly.')
  if (current.status === 'published') return { id, status: 'published' }
  validatePublishableProduct(current)
  await repository.updateProduct(id, { status: 'published', updatedAt: now, updatedBy: auth.uid, revision: (Number.isSafeInteger(current.revision) ? current.revision : 0) + 1 }, current.slug, { revision: Number.isSafeInteger(current.revision) ? current.revision : 0, status: current.status })
  return { id, status: 'published' }
}

export async function archiveCatalogProduct({ auth, data, repository, now }) {
  assertAdmin(auth)
  assertPlainObject(data, 'Request')
  assertOnlyFields(data, new Set(['id']), 'Request')
  const id = data?.id
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) fail('Product identifier is invalid.')
  const current = await repository.getProduct(id)
  if (!current) throw new CatalogError('not-found', 'Product was not found.')
  if (current.status === 'archived') return { id, status: 'archived' }
  await repository.updateProduct(id, { status: 'archived', updatedAt: now, updatedBy: auth.uid, revision: (Number.isSafeInteger(current.revision) ? current.revision : 0) + 1 }, current.slug, { revision: Number.isSafeInteger(current.revision) ? current.revision : 0, status: current.status })
  return { id, status: 'archived' }
}

export async function listAdminCatalogRecords({ auth, repository }) {
  assertAdmin(auth)
  if (typeof repository.listProducts !== 'function') {
    throw new CatalogError('internal', 'Catalog listing is unavailable.')
  }
  return repository.listProducts()
}
