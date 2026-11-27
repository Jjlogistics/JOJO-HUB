import { withTimestamps } from './common.js'

export const COLLECTION = 'coupons'

function isValidDate(value) {
  if (value == null || value === '') return true
  if (value instanceof Date) return Number.isFinite(value.getTime())
  if (typeof value === 'string') return Number.isFinite(Date.parse(value))
  return false
}

export function validate(data = {}) {
  const errors = []
  if (typeof data.code !== 'string' || !data.code.trim()) errors.push('code is required')
  const discountType = data.discountType || 'percentage'
  if (!['percentage', 'fixed_amount'].includes(discountType)) errors.push('discountType is invalid')
  const discountValue = data.discountValue
  if (!Number.isFinite(discountValue) || discountValue <= 0) errors.push('discountValue must be a positive number')
  if (discountType === 'percentage' && discountValue > 100) errors.push('percentage discountValue must be <= 100')
  if (discountType === 'fixed_amount' && (!Number.isInteger(discountValue) || discountValue <= 0)) {
    errors.push('fixed_amount discountValue must be a positive integer (kobo)')
  }
  if (data.minOrderAmount != null && (!Number.isInteger(data.minOrderAmount) || data.minOrderAmount < 0)) {
    errors.push('minOrderAmount must be a non-negative integer')
  }
  if (!isValidDate(data.startsAt)) errors.push('startsAt is invalid')
  if (!isValidDate(data.expiresAt)) errors.push('expiresAt is invalid')
  const startsAt = data.startsAt ? new Date(data.startsAt) : null
  const expiresAt = data.expiresAt ? new Date(data.expiresAt) : null
  if (startsAt && expiresAt && expiresAt.getTime() <= startsAt.getTime()) errors.push('expiresAt must be after startsAt')
  if (data.usageLimit != null && (!Number.isInteger(data.usageLimit) || data.usageLimit < 0)) {
    errors.push('usageLimit must be a non-negative integer')
  }
  if (data.active !== undefined && typeof data.active !== 'boolean') errors.push('active must be a boolean')
  if (errors.length) return { valid: false, errors }
  const value = {
    ...data,
    code: data.code.trim().toUpperCase(),
    discountType,
    discountValue,
    active: data.active !== false,
  }
  if (startsAt) value.startsAt = startsAt
  if (expiresAt) value.expiresAt = expiresAt
  return { valid: true, value: withTimestamps(value) }
}

export const indexes = [{ key: { code: 1 }, unique: true }, { key: { active: 1, expiresAt: 1 } }]