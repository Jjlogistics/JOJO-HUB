import { ObjectId } from 'mongodb'
import { CouponRepository } from '../repositories/couponRepository.js'
import * as couponModel from '../models/couponModel.js'
import { ActivityLogService } from '../services/activityLogService.js'

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

function sanitize(coupon) {
  if (!coupon) return null
  return { ...coupon, id: String(coupon._id || coupon.id || '') }
}

export function createAdminPromotionController({
  couponRepository,
  activityLogService,
} = {}) {
  const repository = couponRepository || new CouponRepository(undefined)
  const logs = activityLogService

  return {
    async list(req, res) {
      try {
        const items = await repository.collection.find({}).sort({ createdAt: -1 }).toArray()
        return res.json({ data: items.map(sanitize) })
      } catch {
        return apiError(res, 500, 'PROMOTION_LIST_FAILED', 'Promotions could not be listed.')
      }
    },

    async get(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) return apiError(res, 400, 'INVALID_PROMOTION_ID', 'Promotion ID is invalid.')
        const promotion = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!promotion) return apiError(res, 404, 'PROMOTION_NOT_FOUND', 'Promotion not found.')
        return res.json({ data: sanitize(promotion) })
      } catch {
        return apiError(res, 500, 'PROMOTION_GET_FAILED', 'Promotion could not be retrieved.')
      }
    },

    async create(req, res) {
      try {
        const { code, discountType, discountValue, minOrderAmount, startsAt, expiresAt, usageLimit, active } = req.body || {}
        if (typeof code !== 'string' || code.trim().length === 0) return apiError(res, 400, 'INVALID_PROMOTION_CODE', 'Promotion code is required.')
        const validation = couponModel.validate({ code, discountType, discountValue, minOrderAmount, startsAt, expiresAt, usageLimit, active })
        if (!validation.valid) return apiError(res, 400, 'INVALID_PROMOTION_DATA', validation.errors.join('; '))
        try {
          const created = await repository.collection.insertOne(validation.value)
          const promotion = await repository.collection.findOne({ _id: created.insertedId })
          try {
            await logs?.log?.({
              adminId: req.admin?.id || 'system',
              adminEmail: req.admin?.email || 'system',
              action: 'promotion.create',
              resourceType: 'promotion',
              resourceId: promotion._id.toString(),
              details: { code: promotion.code, active: promotion.active },
              ipAddress: req.ip || null,
              userAgent: req.get('User-Agent') || null,
            }).catch(() => {})
          } catch {}
          return res.status(201).json({ data: sanitize(promotion) })
        } catch (error) {
          if (error?.code === 11000) return apiError(res, 409, 'PROMOTION_ALREADY_EXISTS', 'A promotion with this code already exists.')
          throw error
        }
      } catch {
        return apiError(res, 500, 'PROMOTION_CREATE_FAILED', 'Promotion could not be created.')
      }
    },

    async update(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) return apiError(res, 400, 'INVALID_PROMOTION_ID', 'Promotion ID is invalid.')
        const existing = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!existing) return apiError(res, 404, 'PROMOTION_NOT_FOUND', 'Promotion not found.')
        const { code, discountType, discountValue, minOrderAmount, startsAt, expiresAt, usageLimit, active } = req.body || {}
        const validation = couponModel.validate({ ...existing, code, discountType, discountValue, minOrderAmount, startsAt, expiresAt, usageLimit, active })
        if (!validation.valid) return apiError(res, 400, 'INVALID_PROMOTION_DATA', validation.errors.join('; '))
        const { _id, ...updateValues } = validation.value
        await repository.collection.updateOne({ _id: new ObjectId(req.params.id) }, { $set: updateValues })
        const promotion = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        try {
          await logs?.log?.({
            adminId: req.admin?.id || 'system',
            adminEmail: req.admin?.email || 'system',
            action: 'promotion.update',
            resourceType: 'promotion',
            resourceId: promotion._id.toString(),
            details: { code: promotion.code },
            ipAddress: req.ip || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        } catch {}
        return res.json({ data: sanitize(promotion) })
      } catch {
        return apiError(res, 500, 'PROMOTION_UPDATE_FAILED', 'Promotion could not be updated.')
      }
    },

    async delete(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) return apiError(res, 400, 'INVALID_PROMOTION_ID', 'Promotion ID is invalid.')
        const existing = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!existing) return apiError(res, 404, 'PROMOTION_NOT_FOUND', 'Promotion not found.')
        await repository.collection.deleteOne({ _id: new ObjectId(req.params.id) })
        try {
          await logs?.log?.({
            adminId: req.admin?.id || 'system',
            adminEmail: req.admin?.email || 'system',
            action: 'promotion.delete',
            resourceType: 'promotion',
            resourceId: req.params.id,
            details: { code: existing.code },
            ipAddress: req.ip || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        } catch {}
        return res.json({ ok: true })
      } catch {
        return apiError(res, 500, 'PROMOTION_DELETE_FAILED', 'Promotion could not be deleted.')
      }
    },
  }
}
