import { getDatabase } from '../config/db.js'
import { CartRepository } from '../repositories/cartRepository.js'
import { BSON } from 'mongodb'
import { ProductRepository } from '../repositories/productRepository.js'
import { toPublicProductProjection } from '../models/productModel.js'
import { normalizeCartRevision } from '../models/cartModel.js'
import {
  CartLineValidationError,
  calculateVariantPrice,
  createCartLineId,
  createLegacyCartLineId,
  fingerprintCartOperation,
  normalizeCartConfiguration,
} from '../utils/cartLine.js'

export class CartValidationError extends Error {
  constructor(message, code = 'INVALID_CART_REQUEST', status = 400) {
    super(message)
    this.name = 'CartValidationError'
    this.code = code
    this.status = status
  }
}

export class CartUnavailableError extends Error {
  constructor(message = 'Cart service is temporarily unavailable.') {
    super(message)
    this.name = 'CartUnavailableError'
    this.code = 'CART_UNAVAILABLE'
    this.status = 503
  }
}

export class CartConflictError extends Error {
  constructor(message = 'Cart was updated by another request. Please retry.', code = 'CART_UPDATE_CONFLICT', status = 409) {
    super(message)
    this.name = 'CartConflictError'
    this.code = code
    this.status = status
  }
}

const MAX_QUANTITY = 99
const MAX_ITEMS = 100
const MAX_MUTATION_RETRIES = 3
const MAX_RECONCILE_RETRIES = 3
const MERGE_OPERATION_TYPE = 'cart_merge'
const MERGE_RECEIPT_RETENTION_MS = 24 * 60 * 60 * 1000
const MAX_OPERATION_RECEIPTS = 16
const MAX_OPERATION_RECEIPT_BYTES = 64 * 1024
const ITEM_ISSUE = {
  UNAVAILABLE: 'PRODUCT_UNAVAILABLE',
  OUT_OF_STOCK: 'OUT_OF_STOCK',
  NOT_FOUND: 'PRODUCT_NOT_FOUND',
  PRICE_CHANGED: 'PRICE_CHANGED',
}

function requireUid(firebaseIdentity) {
  const uid = typeof firebaseIdentity?.uid === 'string' ? firebaseIdentity.uid.trim() : ''
  if (!uid) throw new CartValidationError('Authentication is required.', 'AUTHENTICATION_REQUIRED', 401)
  return uid
}

function assertNoUnexpectedFields(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new CartValidationError('Request body must be a JSON object.')
  }
  for (const key of Object.keys(body)) {
    if (!allowed.has(key)) throw new CartValidationError(`Unexpected field: ${key}`)
  }
}

function parseQuantity(value, { required = true } = {}) {
  if (value == null && !required) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) {
    throw new CartValidationError('Quantity must be an integer.')
  }
  if (value <= 0) throw new CartValidationError('Quantity must be greater than zero.')
  if (value > MAX_QUANTITY) throw new CartValidationError(`Quantity must not exceed ${MAX_QUANTITY}.`)
  return value
}

function parseProductId(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 128) {
    throw new CartValidationError('Product ID is invalid.', 'INVALID_PRODUCT_ID')
  }
  return value.trim()
}

function canonicalProductId(product) {
  const projected = toPublicProductProjection(product)
  if (projected?.id) return String(projected.id)
  if (product?.id) return String(product.id)
  if (product?.firebaseProductId) return String(product.firebaseProductId)
  if (product?._id) return String(product._id)
  if (product?.slug) return String(product.slug)
  return null
}

function canonicalStoredProductId(item) {
  if (item && typeof item.productId === 'string' && item.productId.trim()) return item.productId.trim()
  if (item && typeof item.slug === 'string' && item.slug.trim()) return item.slug.trim()
  return null
}

function normalizeStoredItem(item) {
  if (!item || typeof item !== 'object') return null
  const productId = canonicalStoredProductId(item)
  if (!productId) return null
  const selectedVariants = item.selectedVariants && typeof item.selectedVariants === 'object' && !Array.isArray(item.selectedVariants)
    ? item.selectedVariants
    : {}
  const personalization = item.personalization && typeof item.personalization === 'object' && !Array.isArray(item.personalization)
    ? item.personalization
    : {}
  return {
    ...item,
    productId,
    lineId: typeof item.lineId === 'string' && item.lineId.trim()
      ? item.lineId.trim()
      : createCartLineId(productId, selectedVariants, personalization),
    selectedVariants,
    personalization,
  }
}

function isDuplicateKey(error) {
  return error?.code === 11000 || error?.code === 'duplicate-key'
}

function isKnownCartConflict(error) {
  return error instanceof CartConflictError || error?.code === 'CART_UPDATE_CONFLICT'
}

function currentPurchasable(product) {
  const projected = toPublicProductProjection(product)
  if (!projected || projected.catalogAvailability?.status !== 'in-stock') return null
  if (!Number.isSafeInteger(projected.catalogPriceKobo) || projected.catalogPriceKobo <= 0) return null
  return projected
}

function toAvailableItem(product, quantity, previousUnitPriceKobo, configuration = {}, lineId) {
  const projected = currentPurchasable(product)
  if (!projected) return null
  const unitPriceKobo = calculateVariantPrice(projected, configuration.selectedVariants || {}, projected.catalogPriceKobo)
  const productId = projected.id || projected.slug
  const item = {
    lineId: lineId || createCartLineId(productId, configuration.selectedVariants || {}, configuration.personalization || {}),
    productId,
    slug: projected.slug || null,
    name: projected.name,
    image: projected.image || (projected.images?.[0]?.url ?? null),
    quantity,
    selectedVariants: configuration.selectedVariants || {},
    personalization: configuration.personalization || {},
    unitPriceKobo,
    lineTotalKobo: unitPriceKobo * quantity,
    currency: 'NGN',
    purchasable: true,
  }
  if (Number.isSafeInteger(previousUnitPriceKobo) && previousUnitPriceKobo !== unitPriceKobo) {
    item.priceChanged = true
    item.previousUnitPriceKobo = previousUnitPriceKobo
  }
  return item
}

function toUnavailableItem(item, issue, detail = {}) {
  return {
    lineId: item?.lineId || createLegacyCartLineId(item),
    productId: canonicalStoredProductId(item) || String(item?.productId || ''),
    slug: typeof item?.slug === 'string' ? item.slug : null,
    name: typeof item?.name === 'string' ? item.name : 'Unavailable product',
    image: typeof item?.image === 'string' ? item.image : null,
    quantity: Number.isSafeInteger(item?.quantity) && item.quantity > 0 ? Math.min(item.quantity, MAX_QUANTITY) : 1,
    selectedVariants: item?.selectedVariants && typeof item.selectedVariants === 'object' && !Array.isArray(item.selectedVariants) ? item.selectedVariants : {},
    personalization: item?.personalization && typeof item.personalization === 'object' && !Array.isArray(item.personalization) ? item.personalization : {},
    unitPriceKobo: 0,
    lineTotalKobo: 0,
    currency: 'NGN',
    purchasable: false,
    issue,
    ...detail,
  }
}

function computeCart(uid, revision, items) {
  const safeItems = Array.isArray(items) ? items : []
  const purchasableItems = safeItems.filter((i) => i.purchasable !== false)
  const unavailableItems = safeItems.filter((i) => i.purchasable === false)
  const subtotalKobo = purchasableItems.reduce((sum, item) => sum + (item.lineTotalKobo || 0), 0)
  const itemCount = purchasableItems.reduce((sum, item) => sum + (item.quantity || 0), 0)
  return {
    userId: uid,
    revision: Number.isSafeInteger(revision) && revision >= 0 ? revision : 0,
    items: safeItems,
    unavailableItems,
    itemCount,
    subtotalKobo,
    currency: 'NGN',
  }
}

function emptyCart(uid) {
  return computeCart(uid, 0, [])
}

function parseIdempotencyKey(value) {
  const key = Array.isArray(value) ? value[0] : value
  if (typeof key !== 'string' || !key.trim()) {
    throw new CartValidationError('Idempotency-Key header is required.', 'IDEMPOTENCY_KEY_REQUIRED')
  }
  const normalized = key.trim()
  if (normalized.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(normalized)) {
    throw new CartValidationError('Idempotency-Key header is invalid.', 'INVALID_IDEMPOTENCY_KEY')
  }
  return normalized
}

function isValidExpiry(value, now = Date.now()) {
  const time = value instanceof Date ? value.getTime() : Date.parse(value)
  return Number.isFinite(time) && time > now
}

function cloneForReceipt(value) {
  return JSON.parse(JSON.stringify(value))
}

function receiptBytes(receipts) {
  return BSON.calculateObjectSize({ recentOperations: receipts })
}

function receiptConflict(code, message) {
  return new CartConflictError(message, code, 409)
}

export class CartService {
  constructor(db, { cartRepository, productRepository, maxRetries = MAX_MUTATION_RETRIES, maxReconcileRetries = MAX_RECONCILE_RETRIES } = {}) {
    this.db = db || null
    this.cartRepository = cartRepository || null
    this.productRepository = productRepository || null
    this.maxRetries = Number.isSafeInteger(maxRetries) && maxRetries >= 0 ? maxRetries : MAX_MUTATION_RETRIES
    this.maxReconcileRetries = Number.isSafeInteger(maxReconcileRetries) && maxReconcileRetries >= 0 ? maxReconcileRetries : MAX_RECONCILE_RETRIES
  }

  getCartRepository() {
    if (this.cartRepository) return this.cartRepository
    const db = this.db || getDatabase()
    this.cartRepository = new CartRepository(db)
    return this.cartRepository
  }

  getProductRepository() {
    if (this.productRepository) return this.productRepository
    const db = this.db || getDatabase()
    this.productRepository = new ProductRepository(db)
    return this.productRepository
  }

  async _loadCart(uid) {
    try {
      return await this.getCartRepository().findByUserId(uid)
    } catch {
      throw new CartUnavailableError()
    }
  }

  async _loadCartForRead(uid) {
    const cart = await this._loadCart(uid)
    if (!cart) return null
    const withRevision = await this._ensureRevision(uid, cart)
    return withRevision || cart
  }

  // Conditional recovery/normalization: handles missing/null and non-null invalid revisions without endless retries.
  async _ensureRevision(uid, cart) {
    if (!cart) return null
    if (normalizeCartRevision(cart.revision) != null) return cart
    const observed = cart.revision
    const isMissingOrNull = observed == null
    const isScalar = typeof observed === 'number' || typeof observed === 'string' || typeof observed === 'boolean'
    if (!isMissingOrNull && !isScalar) {
      // Non-scalar invalid value: cannot be matched safely by exact scalar filter; fail safe (no endless retry, no overwrite).
      throw new CartConflictError('Cart revision is invalid. Please retry.', 'CART_REVISION_INVALID', 409)
    }
    try {
      const recovered = await this.getCartRepository().recoverInvalidRevision?.(uid, observed)
      if (recovered?.ok && recovered.cart) return recovered.cart
    } catch (error) {
      if (error instanceof CartConflictError || error instanceof CartValidationError) throw error
      throw new CartUnavailableError()
    }
    // Another request changed/upgraded concurrently; reload.
    return this._loadCart(uid)
  }

  async _findProduct(productId) {
    try {
      return await this.getProductRepository().findById(productId)
        || await this.getProductRepository().findAdminByIdentifier?.(productId)
        || null
    } catch {
      throw new CartUnavailableError()
    }
  }

  _requirePurchasable(product, requestedQuantity = 1) {
    if (!product) throw new CartValidationError('Product not found.', 'PRODUCT_NOT_FOUND', 404)
    const item = toAvailableItem(product, requestedQuantity)
    if (!item) {
      const projected = toPublicProductProjection(product)
      if (!projected) throw new CartValidationError('Product is not available for purchase.', 'PRODUCT_UNAVAILABLE', 409)
      if (projected.catalogAvailability?.status !== 'in-stock') {
        throw new CartValidationError('Product is out of stock.', 'PRODUCT_OUT_OF_STOCK', 409)
      }
      throw new CartValidationError('Product pricing is unavailable.', 'PRODUCT_UNAVAILABLE', 409)
    }
    return item
  }

  async _reconcileItems(items) {
    const normalized = (Array.isArray(items) ? items : []).map(normalizeStoredItem).filter(Boolean)
    const reconciled = []
    for (const item of normalized) {
      let product
      try {
        product = await this._findProduct(item.productId)
      } catch (error) {
        if (error instanceof CartUnavailableError) throw error
        throw new CartUnavailableError()
      }
      if (!product) {
        reconciled.push(toUnavailableItem(item, ITEM_ISSUE.NOT_FOUND, { message: 'Product is no longer available.' }))
        continue
      }
      const projected = toPublicProductProjection(product)
      if (!projected) {
        reconciled.push(toUnavailableItem(item, ITEM_ISSUE.UNAVAILABLE, { message: 'Product is not available for purchase.' }))
        continue
      }
      if (projected.catalogAvailability?.status !== 'in-stock') {
        reconciled.push(toUnavailableItem(item, ITEM_ISSUE.OUT_OF_STOCK, { message: 'Product is currently out of stock.' }))
        continue
      }
      let available
      try {
        const configuration = normalizeCartConfiguration(projected, item.selectedVariants, item.personalization)
        available = toAvailableItem(product, item.quantity, item.unitPriceKobo, configuration, item.lineId)
      } catch (error) {
        if (error instanceof CartLineValidationError) {
          reconciled.push(toUnavailableItem(item, 'INVALID_CONFIGURATION', { message: 'This cart configuration is no longer available.' }))
          continue
        }
        throw error
      }
      if (!available) {
        reconciled.push(toUnavailableItem(item, ITEM_ISSUE.UNAVAILABLE, { message: 'Product pricing is unavailable.' }))
        continue
      }
      reconciled.push(available)
    }
    return reconciled
  }

  async _commitMutation(uid, mutator) {
    const repo = this.getCartRepository()
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      let cart = await this._loadCart(uid)
      cart = await this._ensureRevision(uid, cart)
      if (!cart) {
        const base = { userId: uid, items: [], revision: 0 }
        const nextItems = await mutator(base, { isNew: true })
        if (nextItems == null) return emptyCart(uid)
        let createResult
        try {
          createResult = await repo.createIfAbsent(uid, { items: nextItems })
        } catch (error) {
          if (isDuplicateKey(error)) continue
          throw new CartUnavailableError()
        }
        if (createResult.created) return computeCart(uid, createResult.cart.revision, createResult.cart.items)
        continue
      }
      const expectedRevision = normalizeCartRevision(cart.revision)
      if (expectedRevision == null) continue // legacy upgrade raced; reload/retry
      const nextItems = await mutator({ ...cart, revision: expectedRevision, items: Array.isArray(cart.items) ? cart.items : [] }, { isNew: false })
      if (nextItems == null) return computeCart(uid, expectedRevision, cart.items)
      let saved
      try {
        saved = await repo.saveIfRevisionMatches(uid, expectedRevision, { items: nextItems })
      } catch (error) {
        if (isKnownCartConflict(error) || isDuplicateKey(error)) continue
        throw new CartUnavailableError()
      }
      if (saved.ok) return computeCart(uid, saved.cart.revision, saved.cart.items)
    }
    throw new CartConflictError('Cart was updated by another request. Please retry.')
  }

  async getCart(firebaseIdentity) {
    const uid = requireUid(firebaseIdentity)
    const repo = this.getCartRepository()
    for (let attempt = 0; attempt <= this.maxReconcileRetries; attempt++) {
      let cart = await this._loadCart(uid)
      cart = await this._ensureRevision(uid, cart)
      if (!cart) return { data: emptyCart(uid) }

      const expectedRevision = normalizeCartRevision(cart.revision)
      if (expectedRevision == null) continue

      const reconciled = await this._reconcileItems(cart.items)
      const before = JSON.stringify((Array.isArray(cart.items) ? cart.items : []).map(normalizeStoredItem).filter(Boolean))
      const after = JSON.stringify(reconciled)
      if (before === after) {
        // No reconciliation changes: verify revision still current before returning (bounded conflict-safe strategy).
        const latest = await this._loadCartForRead(uid)
        if (!latest) return { data: emptyCart(uid) }
        const latestRevision = normalizeCartRevision(latest.revision)
        if (latestRevision == null) continue
        if (latestRevision !== expectedRevision) continue // concurrent mutation after load; reload/reconcile
        const latestBefore = JSON.stringify((Array.isArray(latest.items) ? latest.items : []).map(normalizeStoredItem).filter(Boolean))
        if (latestBefore !== before) continue // item state changed; reconcile latest
        return { data: computeCart(uid, expectedRevision, reconciled) }
      }

      let saved
      try {
        saved = await repo.saveIfRevisionMatches(uid, expectedRevision, { items: reconciled })
      } catch (error) {
        if (isKnownCartConflict(error)) continue
        throw new CartUnavailableError('Cart service is temporarily unavailable.')
      }
      if (saved.ok) {
        return { data: computeCart(uid, saved.cart.revision, saved.cart.items) }
      }
      // Genuine revision conflict: another mutation won. Reload latest cart and retry reconciliation.
    }
    throw new CartConflictError('Cart was updated by another request. Please retry.')
  }

  async addItem(firebaseIdentity, body) {
    const uid = requireUid(firebaseIdentity)
    assertNoUnexpectedFields(body, new Set(['productId', 'quantity', 'selectedVariants', 'personalization']))
    const requestedId = parseProductId(body?.productId)
    const quantity = parseQuantity(body?.quantity)
    const product = await this._findProduct(requestedId)
    if (!product) throw new CartValidationError('Product not found.', 'PRODUCT_NOT_FOUND', 404)
    const productId = canonicalProductId(product)
    if (!productId) throw new CartValidationError('Product ID is invalid.', 'INVALID_PRODUCT_ID')
    const projected = toPublicProductProjection(product)
    if (!projected) throw new CartValidationError('Product is not available for purchase.', 'PRODUCT_UNAVAILABLE', 409)
    let configuration
    try {
      configuration = normalizeCartConfiguration(projected, body?.selectedVariants, body?.personalization)
      calculateVariantPrice(projected, configuration.selectedVariants, projected.catalogPriceKobo)
    } catch (error) {
      if (error instanceof CartLineValidationError) throw new CartValidationError(error.message, error.code, error.status || 400)
      throw error
    }
    const lineId = createCartLineId(productId, configuration.selectedVariants, configuration.personalization)

    return {
      data: await this._commitMutation(uid, async (base) => {
        const existingItems = (Array.isArray(base.items) ? base.items : []).map(normalizeStoredItem).filter(Boolean)
        const index = existingItems.findIndex((i) => i.lineId === lineId)
        const nextQty = (index >= 0 ? (existingItems[index].quantity || 0) : 0) + quantity
        if (nextQty > MAX_QUANTITY) throw new CartValidationError(`Quantity must not exceed ${MAX_QUANTITY}.`)
        if (index < 0 && existingItems.length >= MAX_ITEMS) throw new CartValidationError('Cart item limit reached.', 'CART_LIMIT_REACHED', 409)
        const item = toAvailableItem(product, nextQty, index >= 0 ? existingItems[index].unitPriceKobo : undefined, configuration, lineId)
        if (!item) throw new CartValidationError('Product is not available for purchase.', 'PRODUCT_UNAVAILABLE', 409)
        if (index >= 0) existingItems[index] = item; else existingItems.push(item)
        return existingItems
      }),
    }
  }

  async updateItem(firebaseIdentity, productIdParam, body) {
    const uid = requireUid(firebaseIdentity)
    const requestedId = parseProductId(productIdParam)
    assertNoUnexpectedFields(body, new Set(['quantity']))
    const quantity = parseQuantity(body?.quantity)

    return {
      data: await this._commitMutation(uid, async (base) => {
        const existingItems = (Array.isArray(base.items) ? base.items : []).map(normalizeStoredItem).filter(Boolean)
        const matches = existingItems.reduce((indexes, item, index) => {
          if (item.lineId === requestedId || item.productId === requestedId) indexes.push(index)
          return indexes
        }, [])
        if (matches.length > 1 && !existingItems.some((item) => item.lineId === requestedId)) {
          throw new CartValidationError('A cart line identifier is required for this product.', 'CART_LINE_AMBIGUOUS', 409)
        }
        const index = matches[0]
        if (matches.length === 0) throw new CartValidationError('Cart item not found.', 'CART_ITEM_NOT_FOUND', 404)
        const existing = existingItems[index]
        const product = await this._findProduct(existing.productId)
        if (!product) throw new CartValidationError('Product not found.', 'PRODUCT_NOT_FOUND', 404)
        const projected = toPublicProductProjection(product)
        if (!projected) throw new CartValidationError('Cart item is no longer available.', 'CART_LINE_UNAVAILABLE', 409)
        try {
          const configuration = normalizeCartConfiguration(projected, existing.selectedVariants, existing.personalization)
          const updated = toAvailableItem(product, quantity, existing.unitPriceKobo, configuration, existing.lineId)
          if (!updated) throw new CartValidationError('Cart item is no longer available.', 'CART_LINE_UNAVAILABLE', 409)
          existingItems[index] = updated
        } catch (error) {
          if (error instanceof CartLineValidationError) {
            throw new CartValidationError('Cart item configuration is unavailable.', 'CART_LINE_UNAVAILABLE', 409)
          }
          throw error
        }
        return existingItems
      }),
    }
  }

  async removeItem(firebaseIdentity, productIdParam) {
    const uid = requireUid(firebaseIdentity)
    const requestedId = parseProductId(productIdParam)
    return {
      data: await this._commitMutation(uid, async (base) => {
        const existingItems = (Array.isArray(base.items) ? base.items : []).map(normalizeStoredItem).filter(Boolean)
        const matches = existingItems.reduce((indexes, item, index) => {
          if (item.lineId === requestedId || item.productId === requestedId) indexes.push(index)
          return indexes
        }, [])
        if (matches.length > 1 && !existingItems.some((item) => item.lineId === requestedId)) {
          throw new CartValidationError('A cart line identifier is required for this product.', 'CART_LINE_AMBIGUOUS', 409)
        }
        if (matches.length === 0) throw new CartValidationError('Cart item not found.', 'CART_ITEM_NOT_FOUND', 404)
        const filtered = existingItems.filter((_item, index) => index !== matches[0])
        return filtered
      }),
    }
  }

  async mergeCart(firebaseIdentity, idempotencyHeader, body) {
    const uid = requireUid(firebaseIdentity)
    const operationId = parseIdempotencyKey(idempotencyHeader)
    assertNoUnexpectedFields(body, new Set(['items']))
    if (!Array.isArray(body.items)) {
      throw new CartValidationError('Merge items must be an array.')
    }
    if (body.items.length > MAX_ITEMS) {
      throw new CartValidationError(`Merge cannot contain more than ${MAX_ITEMS} lines.`, 'CART_LIMIT_REACHED', 409)
    }

    const requestItems = body.items.map((line) => {
      assertNoUnexpectedFields(line, new Set(['productId', 'quantity', 'selectedVariants', 'personalization']))
      const productId = parseProductId(line?.productId)
      const quantity = parseQuantity(line?.quantity)
      if (line?.selectedVariants !== undefined &&
        (!line.selectedVariants || typeof line.selectedVariants !== 'object' || Array.isArray(line.selectedVariants))) {
        throw new CartValidationError('Selected variants are invalid.', 'INVALID_CART_CONFIGURATION')
      }
      if (line?.personalization !== undefined &&
        (!line.personalization || typeof line.personalization !== 'object' || Array.isArray(line.personalization))) {
        throw new CartValidationError('Personalization is invalid.', 'INVALID_CART_CONFIGURATION')
      }
      return {
        productId,
        quantity,
        selectedVariants: line?.selectedVariants === undefined ? {} : line.selectedVariants,
        personalization: line?.personalization === undefined ? {} : line.personalization,
      }
    })
    const rawFingerprintHash = fingerprintCartOperation(MERGE_OPERATION_TYPE, {
      items: requestItems,
    })
    const repo = this.getCartRepository()
    const now = Date.now()

    let existingReceipt
    try {
      existingReceipt = await repo.findOperationReceipt(uid, operationId)
    } catch {
      throw new CartUnavailableError()
    }
    if (existingReceipt && isValidExpiry(existingReceipt.expiresAt, now) && existingReceipt.fingerprintHash === rawFingerprintHash) {
      return cloneForReceipt(existingReceipt.resultSnapshot)
    }
    const candidates = []
    const unmergedItems = []
    const canonicalFingerprintItems = []
    for (const requestItem of requestItems) {
      const product = await this._findProduct(requestItem.productId)
      if (!product) {
        canonicalFingerprintItems.push(requestItem)
        unmergedItems.push({ ...requestItem, reasonCode: ITEM_ISSUE.NOT_FOUND, message: 'Product is no longer available.' })
        continue
      }
      const projected = toPublicProductProjection(product)
      if (!projected || projected.catalogAvailability?.status !== 'in-stock') {
        canonicalFingerprintItems.push(requestItem)
        unmergedItems.push({ ...requestItem, reasonCode: ITEM_ISSUE.UNAVAILABLE, message: 'Product is not available for purchase.' })
        continue
      }
      let configuration
      try {
        configuration = normalizeCartConfiguration(projected, requestItem.selectedVariants, requestItem.personalization)
      } catch (error) {
        if (error instanceof CartLineValidationError) {
          canonicalFingerprintItems.push(requestItem)
          unmergedItems.push({ ...requestItem, reasonCode: error.code, message: error.message })
          continue
        }
        throw error
      }
      const lineId = createCartLineId(projected.id || projected.slug, configuration.selectedVariants, configuration.personalization)
      canonicalFingerprintItems.push({
        productId: projected.id || projected.slug,
        quantity: requestItem.quantity,
        selectedVariants: configuration.selectedVariants,
        personalization: configuration.personalization,
      })
      const item = toAvailableItem(product, requestItem.quantity, undefined, configuration, lineId)
      if (!item) {
        unmergedItems.push({ ...requestItem, reasonCode: ITEM_ISSUE.UNAVAILABLE, message: 'Product pricing is unavailable.' })
        continue
      }
      candidates.push({ item, product, configuration })
    }
    const fingerprintHash = fingerprintCartOperation(MERGE_OPERATION_TYPE, {
      items: canonicalFingerprintItems,
    })
    if (existingReceipt && isValidExpiry(existingReceipt.expiresAt, now)) {
      if (existingReceipt.fingerprintHash !== fingerprintHash && existingReceipt.fingerprintHash !== rawFingerprintHash) {
        throw receiptConflict('IDEMPOTENCY_KEY_REUSED', 'Idempotency key was already used for a different merge.')
      }
      return cloneForReceipt(existingReceipt.resultSnapshot)
    }

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      let cart = await this._loadCart(uid)
      cart = await this._ensureRevision(uid, cart)
      if (cart) {
        let receipt
        try { receipt = await repo.findOperationReceipt(uid, operationId) } catch { throw new CartUnavailableError() }
        if (receipt && isValidExpiry(receipt.expiresAt)) {
          if (receipt.fingerprintHash !== fingerprintHash && receipt.fingerprintHash !== rawFingerprintHash) {
            throw receiptConflict('IDEMPOTENCY_KEY_REUSED', 'Idempotency key was already used for a different merge.')
          }
          return cloneForReceipt(receipt.resultSnapshot)
        }
      }

      const expectedRevision = cart ? normalizeCartRevision(cart.revision) : 0
      if (cart && expectedRevision == null) continue
      const existingItems = cart ? await this._reconcileItems(cart.items) : []
      const nextItems = existingItems.map((item) => ({ ...item }))
      const attemptUnmerged = [...unmergedItems]
      for (const candidate of candidates) {
        const index = nextItems.findIndex((item) => item.lineId === candidate.item.lineId)
        if (index >= 0) {
          const nextQuantity = (nextItems[index].quantity || 0) + candidate.item.quantity
          if (nextQuantity > MAX_QUANTITY) {
            attemptUnmerged.push({
              productId: candidate.item.productId,
              quantity: candidate.item.quantity,
              selectedVariants: candidate.item.selectedVariants,
              personalization: candidate.item.personalization,
              reasonCode: 'QUANTITY_LIMIT',
              message: `Quantity must not exceed ${MAX_QUANTITY} per line.`,
            })
            continue
          }
          nextItems[index] = toAvailableItem(candidate.product, nextQuantity, nextItems[index].unitPriceKobo, candidate.configuration, candidate.item.lineId)
        } else if (nextItems.length >= MAX_ITEMS) {
          attemptUnmerged.push({
            productId: candidate.item.productId,
            quantity: candidate.item.quantity,
            selectedVariants: candidate.item.selectedVariants,
            personalization: candidate.item.personalization,
            reasonCode: 'CART_LIMIT_REACHED',
            message: `Cart cannot contain more than ${MAX_ITEMS} lines.`,
          })
        } else {
          nextItems.push(candidate.item)
        }
      }

      const resultSnapshot = {
        data: computeCart(uid, expectedRevision + 1, nextItems),
        unmergedItems: attemptUnmerged,
      }
      const cutoff = Date.now()
      const previousReceipts = (Array.isArray(cart?.recentOperations) ? cart.recentOperations : [])
        .filter((receipt) => isValidExpiry(receipt?.expiresAt, cutoff))
      const receipt = {
        operationId,
        operationType: MERGE_OPERATION_TYPE,
        fingerprintHash,
        resultRevision: expectedRevision + 1,
        resultSnapshot: cloneForReceipt(resultSnapshot),
        completedAt: new Date(cutoff),
        expiresAt: new Date(cutoff + MERGE_RECEIPT_RETENTION_MS),
      }
      const recentOperations = [...previousReceipts, receipt]
      if (recentOperations.length > MAX_OPERATION_RECEIPTS) {
        throw receiptConflict('IDEMPOTENCY_RECEIPT_LIMIT', 'Cart idempotency receipt capacity is full; retry after receipts expire.')
      }
      if (receiptBytes(recentOperations) > MAX_OPERATION_RECEIPT_BYTES) {
        throw receiptConflict('IDEMPOTENCY_RECEIPT_TOO_LARGE', 'Cart idempotency receipt storage limit would be exceeded.')
      }

      try {
        if (!cart) {
          const created = await repo.createIfAbsent(uid, { items: nextItems, recentOperations })
          if (created.created) return cloneForReceipt(resultSnapshot)
          continue
        }
        const saved = await repo.saveMergeIfRevisionMatches(uid, expectedRevision, nextItems, recentOperations, undefined, new Date(cutoff))
        if (saved.ok) return cloneForReceipt(resultSnapshot)
      } catch (error) {
        if (isDuplicateKey(error) || isKnownCartConflict(error)) continue
        throw new CartUnavailableError()
      }
    }
    throw new CartConflictError('Cart was updated by another request. Please retry.')
  }

  async clearCart(firebaseIdentity) {
    const uid = requireUid(firebaseIdentity)
    return {
      data: await this._commitMutation(uid, async () => []),
    }
  }
}

