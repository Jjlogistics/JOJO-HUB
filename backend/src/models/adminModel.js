import { requireString, withTimestamps } from './common.js'

export const COLLECTION = 'admins'

export const ADMIN_ROLES = Object.freeze([
  'SUPER_ADMIN',
  'ADMIN',
  'PRODUCT_MANAGER',
  'ORDER_MANAGER',
  'CUSTOMER_SUPPORT',
  'ANALYST',
])

export const ROLE_PERMISSIONS = Object.freeze({
  SUPER_ADMIN: [
    'products:read', 'products:write', 'products:delete',
    'categories:read', 'categories:write', 'categories:delete',
    'inventory:read', 'inventory:write',
    'customers:read', 'customers:write',
    'orders:read', 'orders:write',
    'tickets:read', 'tickets:write',
    'promotions:read', 'promotions:write', 'promotions:delete',
    'activity:read', 'analytics:read',
    'settings:read', 'settings:write',
    'admins:read', 'admins:write',
    'suppliers:read', 'suppliers:write', 'suppliers:delete',
    'refunds:read', 'refunds:write',
    'disputes:read', 'disputes:write',
    'payments:read', 'payments:write',
  ],
  ADMIN: [
    'products:read', 'products:write', 'products:delete',
    'categories:read', 'categories:write', 'categories:delete',
    'inventory:read', 'inventory:write',
    'customers:read', 'customers:write',
    'orders:read', 'orders:write',
    'tickets:read', 'tickets:write',
    'promotions:read', 'promotions:write',
    'activity:read', 'analytics:read',
    'settings:read', 'settings:write',
    'admins:read', 'admins:write',
    'suppliers:read', 'suppliers:write', 'suppliers:delete',
    'refunds:read', 'refunds:write',
    'disputes:read', 'disputes:write',
    'payments:read', 'payments:write',
  ],
  PRODUCT_MANAGER: [
    'products:read', 'products:write',
    'categories:read', 'categories:write',
    'inventory:read', 'inventory:write',
    'suppliers:read', 'suppliers:write',
  ],
  ORDER_MANAGER: [
    'orders:read', 'orders:write',
    'customers:read',
    'refunds:read', 'refunds:write',
    'disputes:read', 'disputes:write',
    'payments:read',
  ],
  CUSTOMER_SUPPORT: [
    'customers:read', 'customers:write',
    'orders:read',
    'tickets:read', 'tickets:write',
    'suppliers:read',
    'refunds:read', 'refunds:write',
    'disputes:read', 'disputes:write',
    'payments:read',
  ],
  ANALYST: [
    'products:read',
    'categories:read',
    'inventory:read',
    'customers:read',
    'orders:read',
    'promotions:read',
    'activity:read',
    'analytics:read',
    'settings:read',
    'tickets:read',
    'suppliers:read',
    'refunds:read',
    'disputes:read',
    'payments:read',
  ],
})

export function hasPermission(role, permission) {
  if (!ADMIN_ROLES.includes(role)) return false
  return ROLE_PERMISSIONS[role] && ROLE_PERMISSIONS[role].includes(permission)
}

export function validate(data = {}) {
  const errors = []
  if (typeof data.email !== 'string' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) errors.push('email must be a valid email address')
  if (data.role !== undefined && !ADMIN_ROLES.includes(data.role)) errors.push('role is invalid')
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data, role: data.role || 'ADMIN' }) }
}

export const indexes = [{ key: { email: 1 }, unique: true }]
