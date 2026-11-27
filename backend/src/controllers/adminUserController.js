import { ObjectId } from 'mongodb'
import { AdminRepository } from '../repositories/adminRepository.js'
import * as adminModel from '../models/adminModel.js'
import { ActivityLogService } from '../services/activityLogService.js'

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

export function createAdminUserController({
  adminRepository,
  activityLogService,
} = {}) {
  const repository = adminRepository || new AdminRepository(undefined)
  const logs = activityLogService

  function sanitize(admin) {
    if (!admin) return null
    const { refreshTokens, ...rest } = admin
    return { ...rest, id: String(admin._id || admin.id || '') }
  }

  return {
    async list(req, res) {
      try {
        const page = /^[1-9]\d*$/.test(String(req.query.page || '1')) ? Number(req.query.page || 1) : null
        const limit = /^[1-9]\d*$/.test(String(req.query.limit || '20')) ? Number(req.query.limit || '20') : null
        if (!page || !limit || page > 10000 || limit > 50) {
          return apiError(res, 400, 'INVALID_PAGINATION', 'Page and limit are invalid.')
        }
        const skip = (page - 1) * limit
        const filter = {}
        if (req.query.role) filter.role = req.query.role
        const items = await repository.collection.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray()
        const total = await repository.collection.countDocuments(filter)
        return res.json({
          data: items.map(sanitize),
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        })
      } catch {
        return apiError(res, 500, 'ADMIN_LIST_FAILED', 'Administrators could not be listed.')
      }
    },

    async get(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) {
          return apiError(res, 400, 'INVALID_ADMIN_ID', 'Administrator ID is invalid.')
        }
        const admin = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!admin) return apiError(res, 404, 'ADMIN_NOT_FOUND', 'Administrator not found.')
        return res.json({ data: sanitize(admin) })
      } catch {
        return apiError(res, 500, 'ADMIN_GET_FAILED', 'Administrator could not be retrieved.')
      }
    },

    async create(req, res) {
      try {
        const { email, role, name } = req.body || {}
        if (typeof email !== 'string' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
          return apiError(res, 400, 'INVALID_EMAIL', 'A valid email address is required.')
        }
        if (role !== undefined && !adminModel.ADMIN_ROLES.includes(role)) {
          return apiError(res, 400, 'INVALID_ROLE', 'Administrator role is invalid.')
        }
        const requestedRole = role || 'ADMIN'
        if (requestedRole === 'SUPER_ADMIN' && req.admin?.role !== 'SUPER_ADMIN') {
          return apiError(res, 403, 'INSUFFICIENT_PERMISSIONS', 'Only a SUPER_ADMIN can assign the SUPER_ADMIN role.')
        }
        const existing = await repository.collection.findOne({ email })
        if (existing) return apiError(res, 409, 'ADMIN_ALREADY_EXISTS', 'An administrator with this email already exists.')

        const validation = adminModel.validate({ email, role: requestedRole, name: name || null })
        if (!validation.valid) {
          return apiError(res, 400, 'INVALID_ADMIN_DATA', validation.errors.join('; '))
        }
        const created = await repository.collection.insertOne(validation.value)
        const admin = await repository.collection.findOne({ _id: created.insertedId })

        try {
          await logs?.log?.({
            adminId: req.admin?.id || 'system',
            adminEmail: req.admin?.email || 'system',
            action: 'admin.create',
            resourceType: 'admin',
            resourceId: admin._id.toString(),
            details: { email: admin.email, role: admin.role },
            ipAddress: req.ip || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        } catch {}

        return res.status(201).json({ data: sanitize(admin) })
      } catch (error) {
        if (error?.code === 11000) {
          return apiError(res, 409, 'ADMIN_ALREADY_EXISTS', 'An administrator with this email already exists.')
        }
        return apiError(res, 500, 'ADMIN_CREATE_FAILED', 'Administrator could not be created.')
      }
    },

    async update(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) {
          return apiError(res, 400, 'INVALID_ADMIN_ID', 'Administrator ID is invalid.')
        }
        const existing = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!existing) return apiError(res, 404, 'ADMIN_NOT_FOUND', 'Administrator not found.')

        const { email, role, name } = req.body || {}
        if (email !== undefined && email !== existing.email) {
          const duplicate = await repository.collection.findOne({ email })
          if (duplicate) return apiError(res, 409, 'ADMIN_ALREADY_EXISTS', 'An administrator with this email already exists.')
        }
        if (role !== undefined && !adminModel.ADMIN_ROLES.includes(role)) {
          return apiError(res, 400, 'INVALID_ROLE', 'Administrator role is invalid.')
        }
        if (role === 'SUPER_ADMIN' && req.admin?.role !== 'SUPER_ADMIN') {
          return apiError(res, 403, 'INSUFFICIENT_PERMISSIONS', 'Only a SUPER_ADMIN can assign the SUPER_ADMIN role.')
        }
        if (existing.role === 'SUPER_ADMIN' && req.admin?.role !== 'SUPER_ADMIN') {
          return apiError(res, 403, 'INSUFFICIENT_PERMISSIONS', 'Only a SUPER_ADMIN can modify a SUPER_ADMIN account.')
        }

        const changes = {}
        if (email !== undefined) changes.email = email
        if (role !== undefined) changes.role = role
        if (name !== undefined) changes.name = name
        changes.updatedBy = req.admin?.id || 'system'

        const validation = adminModel.validate({ ...existing, ...changes })
        if (!validation.valid) {
          return apiError(res, 400, 'INVALID_ADMIN_DATA', validation.errors.join('; '))
        }
        const { _id, ...updateValues } = validation.value
        await repository.collection.updateOne({ _id: new ObjectId(req.params.id) }, { $set: updateValues })
        const admin = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })

        try {
          await logs?.log?.({
            adminId: req.admin?.id || 'system',
            adminEmail: req.admin?.email || 'system',
            action: 'admin.update',
            resourceType: 'admin',
            resourceId: admin._id.toString(),
            details: { changes: Object.keys(changes) },
            ipAddress: req.ip || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        } catch {}

        return res.json({ data: sanitize(admin) })
      } catch {
        return apiError(res, 500, 'ADMIN_UPDATE_FAILED', 'Administrator could not be updated.')
      }
    },

    async delete(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) {
          return apiError(res, 400, 'INVALID_ADMIN_ID', 'Administrator ID is invalid.')
        }
        if (req.admin?.id === req.params.id) {
          return apiError(res, 400, 'CANNOT_DELETE_SELF', 'You cannot delete your own administrator account.')
        }
        const existing = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!existing) return apiError(res, 404, 'ADMIN_NOT_FOUND', 'Administrator not found.')
        if (existing.role === 'SUPER_ADMIN' && req.admin?.role !== 'SUPER_ADMIN') {
          return apiError(res, 403, 'INSUFFICIENT_PERMISSIONS', 'Only a SUPER_ADMIN can delete another SUPER_ADMIN.')
        }
        await repository.collection.deleteOne({ _id: new ObjectId(req.params.id) })

        try {
          await logs?.log?.({
            adminId: req.admin?.id || 'system',
            adminEmail: req.admin?.email || 'system',
            action: 'admin.delete',
            resourceType: 'admin',
            resourceId: req.params.id,
            details: { email: existing.email, role: existing.role },
            ipAddress: req.ip || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        } catch {}

        return res.json({ ok: true })
      } catch {
        return apiError(res, 500, 'ADMIN_DELETE_FAILED', 'Administrator could not be deleted.')
      }
    },
  }
}
