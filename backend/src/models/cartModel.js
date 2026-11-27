import { requireString, withTimestamps } from './common.js'
export const COLLECTION = 'carts'
const MAX_OPERATION_RECEIPTS = 16
const OPERATION_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/
const FINGERPRINT_PATTERN = /^[a-f0-9]{64}$/

export function normalizeCartRevision(revision) {
  return Number.isSafeInteger(revision) && revision >= 1 ? revision : null
}

function validDate(value) {
  if (value instanceof Date) return Number.isFinite(value.getTime())
  if (typeof value === 'string') return Number.isFinite(Date.parse(value))
  return false
}

function validateRecentOperations(receipts, errors) {
  if (!Array.isArray(receipts) || receipts.length > MAX_OPERATION_RECEIPTS) {
    errors.push(`recentOperations must contain no more than ${MAX_OPERATION_RECEIPTS} receipts`)
    return
  }
  const operationIds = new Set()
  for (const [index, receipt] of receipts.entries()) {
    const path = `recentOperations[${index}]`
    if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) {
      errors.push(`${path} must be an object`)
      continue
    }
    if (typeof receipt.operationId !== 'string' || !OPERATION_ID_PATTERN.test(receipt.operationId)) {
      errors.push(`${path}.operationId is invalid`)
    } else if (operationIds.has(receipt.operationId)) {
      errors.push(`${path}.operationId must be unique`)
    } else {
      operationIds.add(receipt.operationId)
    }
    if (receipt.operationType !== 'cart_merge') errors.push(`${path}.operationType is invalid`)
    if (typeof receipt.fingerprintHash !== 'string' || !FINGERPRINT_PATTERN.test(receipt.fingerprintHash)) {
      errors.push(`${path}.fingerprintHash is invalid`)
    }
    if (!Number.isSafeInteger(receipt.resultRevision) || receipt.resultRevision < 1) {
      errors.push(`${path}.resultRevision must be a positive integer`)
    }
    if (!receipt.resultSnapshot || typeof receipt.resultSnapshot !== 'object' || Array.isArray(receipt.resultSnapshot)) {
      errors.push(`${path}.resultSnapshot must be an object`)
    }
    if (!validDate(receipt.completedAt)) errors.push(`${path}.completedAt must be a valid date`)
    if (!validDate(receipt.expiresAt)) errors.push(`${path}.expiresAt must be a valid date`)
    if (validDate(receipt.completedAt) && validDate(receipt.expiresAt) &&
      new Date(receipt.expiresAt).getTime() <= new Date(receipt.completedAt).getTime()) {
      errors.push(`${path}.expiresAt must be after completedAt`)
    }
  }
}

export function validate(data = {}) {
  const errors = []
  requireString(data.userId, 'userId', errors)
  const revision = normalizeCartRevision(data.revision) ?? 1
  if (!Number.isSafeInteger(revision) || revision < 1) errors.push('revision must be a positive integer')
  if (data.recentOperations !== undefined) validateRecentOperations(data.recentOperations, errors)
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data, items: Array.isArray(data.items) ? data.items : [], revision }) }
}
export const indexes = [{ key: { userId: 1 }, unique: true }]
