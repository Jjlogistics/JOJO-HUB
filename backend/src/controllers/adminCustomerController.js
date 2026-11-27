import { ObjectId } from 'mongodb'
import { UserRepository } from '../repositories/userRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'

const MAX_LIMIT = 50

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

const SENSITIVE_USER_FIELDS = new Set([
  'passwordHash',
  'refreshTokens',
  'resetTokenHash',
  'verificationTokenHash',
  'firebaseUid',
  'cartMergeReceipts',
])

function sanitize(user) {
  if (!user) return null
  const out = {}
  for (const [key, value] of Object.entries(user)) {
    if (SENSITIVE_USER_FIELDS.has(key)) continue
    out[key] = value
  }
  out.id = String(user._id || user.id || '')
  return out
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function createAdminCustomerController({
  userRepository,
  activityLogService,
} = {}) {
  const repository = userRepository || new UserRepository(undefined)
  const logs = activityLogService

  return {
    async list(req, res) {
      try {
        const page = /^[1-9]\d*$/.test(String(req.query.page || '1')) ? Number(req.query.page || '1') : 1
        const rawLimit = /^[1-9]\d*$/.test(String(req.query.limit || '20')) ? Number(req.query.limit || '20') : 20
        const limit = Math.min(rawLimit, MAX_LIMIT)
        const skip = (page - 1) * limit
        const filter = {}
        if (req.query.role) filter.role = req.query.role
        if (req.query.search) {
          const s = escapeRegex(String(req.query.search).slice(0, 100))
          filter.$or = [
            { email: { $regex: s, $options: 'i' } },
            { name: { $regex: s, $options: 'i' } },
            { displayName: { $regex: s, $options: 'i' } },
          ]
        }
        const items = await repository.collection.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray()
        const total = await repository.collection.countDocuments(filter)
        return res.json({
          data: items.map(sanitize),
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        })
      } catch {
        return apiError(res, 500, 'CUSTOMER_LIST_FAILED', 'Customers could not be listed.')
      }
    },

    async get(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) return apiError(res, 400, 'INVALID_CUSTOMER_ID', 'Customer ID is invalid.')
        const customer = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!customer) return apiError(res, 404, 'CUSTOMER_NOT_FOUND', 'Customer not found.')
        return res.json({ data: sanitize(customer) })
      } catch {
        return apiError(res, 500, 'CUSTOMER_GET_FAILED', 'Customer could not be retrieved.')
      }
    },

    async update(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) return apiError(res, 400, 'INVALID_CUSTOMER_ID', 'Customer ID is invalid.')
        const existing = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!existing) return apiError(res, 404, 'CUSTOMER_NOT_FOUND', 'Customer not found.')
        const body = req.body || {}
        const forbidden = ['firebaseUid', 'passwordHash', 'refreshTokens', 'resetTokenHash', 'verificationTokenHash', 'role', 'emailVerified', 'email', 'emailNormalized', 'authProvider']
        for (const field of forbidden) {
          if (Object.prototype.hasOwnProperty.call(body, field)) {
            return apiError(res, 400, 'PROTECTED_CUSTOMER_FIELD', 'Protected customer identity fields cannot be modified.')
          }
        }
        const changes = {}
        if (body.name !== undefined) changes.name = typeof body.name === 'string' ? body.name : existing.name
        if (body.displayName !== undefined) changes.displayName = typeof body.displayName === 'string' ? body.displayName : existing.displayName
        changes.updatedBy = req.admin?.id || 'system'
        if (Object.keys(changes).length <= 1) {
          return apiError(res, 400, 'NO_CUSTOMER_CHANGES', 'No supported customer profile fields were provided.')
        }
        const updated = await repository.updateByIdValidated(req.params.id, changes)
        if (!updated) return apiError(res, 404, 'CUSTOMER_NOT_FOUND', 'Customer not found.')
        try {
          await logs?.log?.({
            adminId: req.admin?.id || 'system',
            adminEmail: req.admin?.email || 'system',
            action: 'customer.update',
            resourceType: 'customer',
            resourceId: req.params.id,
            details: { changes: Object.keys(changes).filter((k) => k !== 'updatedBy') },
            ipAddress: req.ip || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        } catch {}
        return res.json({ data: sanitize(updated) })
      } catch {
        return apiError(res, 500, 'CUSTOMER_UPDATE_FAILED', 'Customer could not be updated.')
      }
    },

    async delete(req, res) {
      return apiError(res, 403, 'CUSTOMER_DELETE_FORBIDDEN', 'Customer account deletion is not permitted through this endpoint.')
    },
  }
}