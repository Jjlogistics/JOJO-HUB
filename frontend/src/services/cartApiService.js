import { apiClient } from './apiClient'

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function assertSafeInt(value, field) {
  if (!Number.isSafeInteger(value)) {
    const error = new Error(`Cart service returned an invalid ${field}.`)
    error.code = 'CART_INVALID_RESPONSE'
    throw error
  }
  return value
}

function assertOptionalPlainObject(value) {
  return value == null ? {} : (isPlainObject(value) ? value : null)
}

function assertUnmergedItem(item, index) {
  if (!isPlainObject(item)) throw invalid('unmerged item')
  const productId = typeof item.productId === 'string' && item.productId.trim() ? item.productId.trim() : null
  if (!productId) throw invalid(`unmerged item[${index}].productId`)
  assertSafeInt(item.quantity, `unmerged item[${index}].quantity`)
  if (item.quantity <= 0) throw invalid(`unmerged item[${index}].quantity`)
  const selectedVariants = assertOptionalPlainObject(item.selectedVariants)
  const personalization = assertOptionalPlainObject(item.personalization)
  if (!selectedVariants || !personalization) throw invalid(`unmerged item[${index}] configuration`)
  if (item.reasonCode != null && typeof item.reasonCode !== 'string') throw invalid(`unmerged item[${index}].reasonCode`)
  if (item.message != null && typeof item.message !== 'string') throw invalid(`unmerged item[${index}].message`)
  return { ...item, productId, selectedVariants, personalization }
}

function invalid(field) {
  const error = new Error(`Cart service returned an invalid ${field}.`)
  error.code = 'CART_INVALID_RESPONSE'
  return error
}

function assertCartPayload(response) {
  const cart = response?.data
  if (!isPlainObject(cart) || !Array.isArray(cart.items)) throw invalid('cart response')
  assertSafeInt(cart.revision, 'cart.revision')
  assertSafeInt(cart.itemCount, 'cart.itemCount')
  assertSafeInt(cart.subtotalKobo, 'cart.subtotalKobo')
  if (cart.itemCount < 0 || cart.subtotalKobo < 0) throw invalid('cart totals')
  if (cart.currency !== 'NGN') throw invalid('cart.currency')
  return cart
}

function assertMergeResponse(response) {
  assertCartPayload(response)
  if (response.unmergedItems == null) return { ...response, unmergedItems: [] }
  if (!Array.isArray(response.unmergedItems)) throw invalid('unmergedItems')
  return { ...response, unmergedItems: response.unmergedItems.map(assertUnmergedItem) }
}

export async function getCart() {
  return assertCartPayload(await apiClient.get('/api/cart'))
}

export async function addCartItem({ productId, quantity, selectedVariants, personalization }) {
  const body = { productId, quantity }
  if (selectedVariants && typeof selectedVariants === 'object' && !Array.isArray(selectedVariants) &&
    Object.keys(selectedVariants).length > 0) body.selectedVariants = selectedVariants
  if (personalization && typeof personalization === 'object' && !Array.isArray(personalization) &&
    Object.keys(personalization).length > 0) body.personalization = personalization
  return assertCartPayload(await apiClient.post('/api/cart/items', body))
}

export async function updateCartItem(lineId, quantity) {
  return assertCartPayload(await apiClient.patch(`/api/cart/items/${encodeURIComponent(lineId)}`, { quantity }))
}

export async function removeCartItem(lineId) {
  return assertCartPayload(await apiClient.delete(`/api/cart/items/${encodeURIComponent(lineId)}`))
}

export async function clearCart() {
  return assertCartPayload(await apiClient.delete('/api/cart'))
}

export async function mergeCart(items, idempotencyKey) {
  if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) {
    const error = new Error('Merge operation key is required.')
    error.code = 'IDEMPOTENCY_KEY_REQUIRED'
    throw error
  }
  const response = await apiClient.post(
    '/api/cart/merge',
    { items: Array.isArray(items) ? items : [] },
    { headers: { 'Idempotency-Key': idempotencyKey } },
  )
  return assertMergeResponse(response)
}

