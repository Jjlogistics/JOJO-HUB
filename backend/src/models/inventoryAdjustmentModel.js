import { withTimestamps } from './common.js'

export const COLLECTION = 'inventoryAdjustments'

export function validate(data = {}) {
  const errors = []
  if (typeof data.productId !== 'string' || !data.productId.trim()) errors.push('productId is required')
  if (data.previousQuantity !== null && data.previousQuantity !== undefined &&
    (!Number.isSafeInteger(data.previousQuantity) || data.previousQuantity < 0)) {
    errors.push('previousQuantity must be a non-negative integer or null')
  }
  if (!Number.isSafeInteger(data.newQuantity) || data.newQuantity < 0) {
    errors.push('newQuantity must be a non-negative integer')
  }
  if (!Number.isSafeInteger(data.quantityChanged)) {
    errors.push('quantityChanged must be an integer')
  }
  const previous = Number.isSafeInteger(data.previousQuantity) ? data.previousQuantity : 0
  if (Number.isSafeInteger(data.newQuantity) && data.newQuantity >= 0 &&
    data.quantityChanged !== data.newQuantity - previous) {
    errors.push('quantityChanged must equal newQuantity minus previousQuantity')
  }
  if (typeof data.reason !== 'string' || !data.reason.trim() || data.reason.length > 500) {
    errors.push('reason is required and must be at most 500 characters')
  }
  if (typeof data.adminId !== 'string' || !data.adminId.trim()) errors.push('adminId is required')
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data }) }
}

export const indexes = [
  { key: { productId: 1, createdAt: -1 } },
  { key: { adminId: 1, createdAt: -1 } },
  { key: { createdAt: -1 } },
]
