import { requireString, withTimestamps } from './common.js'

export const COLLECTION = 'activityLogs'

const ALLOWED_ACTIONS = new Set([
  'admin.login',
  'admin.logout',
  'admin.create',
  'admin.update',
  'admin.delete',
  'admin.role.change',
  'product.create',
  'product.update',
  'product.delete',
  'product.publish',
  'product.archive',
  'category.create',
  'category.update',
  'category.delete',
  'inventory.update',
  'customer.update',
  'customer.delete',
  'order.update',
  'order.cancel',
  'order.fulfill',
  'promotion.create',
  'promotion.update',
  'promotion.delete',
  'settings.update',
  'supplier.create',
  'supplier.update',
  'supplier.status.change',
  'supplier.verification.pending',
  'supplier.verification.approved',
  'supplier.verification.rejected',
  'supplier.delete',
  'supplier.product.update',
  'supplier.product.verify',
  'supplier.product.delete',
])

export function validate(data = {}) {
  const errors = []
  requireString(data.adminId, 'adminId', errors)
  requireString(data.adminEmail, 'adminEmail', errors)
  requireString(data.action, 'action', errors)
  if (data.action && !ALLOWED_ACTIONS.has(data.action)) errors.push('action is invalid')
  requireString(data.resourceType, 'resourceType', errors)
  if (data.resourceId !== undefined && data.resourceId !== null && typeof data.resourceId !== 'string') errors.push('resourceId must be a string')
  if (data.details !== undefined && data.details !== null && typeof data.details !== 'object') errors.push('details must be an object')
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data }) }
}

export const indexes = [
  { key: { adminId: 1, createdAt: -1 } },
  { key: { action: 1, createdAt: -1 } },
  { key: { resourceType: 1, resourceId: 1 } },
  { key: { createdAt: -1 } },
]
