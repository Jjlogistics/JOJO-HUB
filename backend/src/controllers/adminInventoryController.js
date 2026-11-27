import { ObjectId } from 'mongodb'
import { ProductRepository } from '../repositories/productRepository.js'
import { InventoryAdjustmentRepository } from '../repositories/inventoryAdjustmentRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'

const MAX_LIMIT = 50

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

function sanitize(product) {
  if (!product) return null
  return { ...product, id: String(product._id || product.id || '') }
}

const ALLOWED_TRACKING_MODES = new Set(['tracked', 'untracked'])

export function createAdminInventoryController({
  productRepository,
  activityLogService,
  adjustments,
} = {}) {
  const repository = productRepository || new ProductRepository(undefined)
  const adjustmentRepo = adjustments || new InventoryAdjustmentRepository(undefined)
  const logs = activityLogService

  return {
    async list(req, res) {
      try {
        const page = /^[1-9]\d*$/.test(String(req.query.page || '1')) ? Number(req.query.page || '1') : 1
        const rawLimit = /^[1-9]\d*$/.test(String(req.query.limit || '50')) ? Number(req.query.limit || '50') : 50
        const limit = Math.min(rawLimit, MAX_LIMIT)
        const skip = (page - 1) * limit
        const filter = {}
        if (req.query.trackingMode) filter['inventory.trackingMode'] = req.query.trackingMode
        const items = await repository.collection.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).toArray()
        const total = await repository.collection.countDocuments(filter)
        return res.json({
          data: items.map((p) => sanitize(p)),
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        })
      } catch {
        return apiError(res, 500, 'INVENTORY_LIST_FAILED', 'Inventory could not be listed.')
      }
    },

    async get(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) return apiError(res, 400, 'INVALID_PRODUCT_ID', 'Product ID is invalid.')
        const product = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!product) return apiError(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found.')
        return res.json({ data: sanitize(product) })
      } catch {
        return apiError(res, 500, 'INVENTORY_GET_FAILED', 'Product inventory could not be retrieved.')
      }
    },

    async update(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) return apiError(res, 400, 'INVALID_PRODUCT_ID', 'Product ID is invalid.')
        const existing = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!existing) return apiError(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found.')
        const { trackingMode, quantity, lowStockThreshold, reason } = req.body || {}
        const changes = { updatedBy: req.admin?.id || 'system' }
        let previousQuantity = existing.inventory?.trackingMode === 'tracked' ? existing.inventory.quantity : null
        let newQuantity = previousQuantity
        let quantityChanged = 0
        const requestedTrackingMode = trackingMode ?? existing.inventory?.trackingMode
        if (trackingMode !== undefined) {
          if (!ALLOWED_TRACKING_MODES.has(trackingMode)) return apiError(res, 400, 'INVALID_TRACKING_MODE', 'Inventory tracking mode is invalid.')
          changes['inventory.trackingMode'] = trackingMode
        }
        if (requestedTrackingMode === 'untracked') {
          changes['inventory.quantity'] = null
          newQuantity = null
        } else if (quantity !== undefined) {
          if (!Number.isSafeInteger(quantity) || quantity < 0) {
            return apiError(res, 400, 'INVALID_QUANTITY', 'Tracked inventory quantity must be a non-negative integer.')
          }
          changes['inventory.quantity'] = quantity
          newQuantity = quantity
        } else if (existing.inventory?.trackingMode !== 'tracked') {
          return apiError(res, 400, 'INVALID_QUANTITY', 'Tracked inventory quantity must be provided when enabling tracking.')
        }
        if (lowStockThreshold !== undefined) {
          if (!Number.isSafeInteger(lowStockThreshold) || lowStockThreshold < 0) {
            return apiError(res, 400, 'INVALID_LOW_STOCK_THRESHOLD', 'Low stock threshold must be a non-negative integer.')
          }
          changes['inventory.lowStockThreshold'] = lowStockThreshold
        }
        if (Object.keys(changes).length <= 1) return apiError(res, 400, 'NO_INVENTORY_CHANGES', 'At least one inventory field must be provided.')
        const currentRevision = Number.isSafeInteger(existing.revision) ? existing.revision : 0
        const revisionFilter = Number.isSafeInteger(existing.revision)
          ? { revision: currentRevision }
          : { $or: [{ revision: { $exists: false } }, { revision: null }] }
        changes.revision = currentRevision + 1
        const write = await repository.collection.updateOne(
          { _id: new ObjectId(req.params.id), ...revisionFilter },
          { $set: changes },
        )
        if (write.matchedCount === 0) {
          return apiError(res, 409, 'INVENTORY_CONCURRENT_MODIFICATION', 'Inventory was modified by another request. Please reload and retry.')
        }
        const product = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })

        if (quantity !== undefined && existing.inventory?.trackingMode === 'tracked' && Number.isSafeInteger(newQuantity)) {
          quantityChanged = newQuantity - previousQuantity
          if (quantityChanged !== 0) {
            try {
              await adjustmentRepo.logAdjustment({
                productId: product._id.toString(),
                previousQuantity,
                newQuantity,
                quantityChanged,
                reason: typeof reason === 'string' && reason.trim() ? reason.trim() : 'Manual stock adjustment',
                adminId: req.admin?.id || 'system',
              }).catch(() => {})
            } catch {}
          }
        }

        try {
          await logs?.log?.({
            adminId: req.admin?.id || 'system',
            adminEmail: req.admin?.email || 'system',
            action: 'inventory.update',
            resourceType: 'inventory',
            resourceId: product._id.toString(),
            details: { changes: Object.keys(changes), quantityChanged },
            ipAddress: req.ip || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        } catch {}
        return res.json({ data: sanitize(product) })
      } catch {
        return apiError(res, 500, 'INVENTORY_UPDATE_FAILED', 'Product inventory could not be updated.')
      }
    },
  }
}
