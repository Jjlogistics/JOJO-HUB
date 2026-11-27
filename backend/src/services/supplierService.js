import { ObjectId } from 'mongodb'
import { SupplierRepository } from '../repositories/supplierRepository.js'
import { SupplierProductRepository } from '../repositories/supplierProductRepository.js'
import * as model from '../models/supplierModel.js'
import * as productModel from '../models/supplierProductModel.js'
import { ActivityLogService } from './activityLogService.js'

const MAX_LIMIT = 50

function parsePagination(query) {
  const page = /^[1-9]\d*$/.test(String(query.page || '1')) ? Number(query.page || '1') : 1
  const rawLimit = /^[1-9]\d*$/.test(String(query.limit || '20')) ? Number(query.limit || '20') : 20
  const limit = Math.min(rawLimit, MAX_LIMIT)
  return { page, limit }
}

function escapeRegex(term) {
  return String(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export class SupplierService {
  constructor({ supplierRepository, supplierProductRepository, activityLogService } = {}) {
    this.repository = supplierRepository || new SupplierRepository(undefined)
    this.productRepository = supplierProductRepository || new SupplierProductRepository(undefined)
    this.activityLogService = activityLogService
  }

  async createSupplier({
    businessName, description, contactName, contactEmail, contactPhone,
    website, address, country, city, categories, productTypes, notes,
    status, verificationStatus,
  }) {
    const validation = model.validateSupplier({
      businessName, description, contactName, contactEmail, contactPhone,
      website, address, country, city, categories, productTypes, notes,
      status, verificationStatus,
    })
    if (!validation.valid) {
      const error = new Error('Validation failed')
      error.code = 'VALIDATION_ERROR'
      error.errors = validation.errors
      throw error
    }

    const supplierId = await this.repository.generateSupplierId()
    const doc = {
      ...validation.value,
      supplierId,
    }

    const created = await this.repository.create(doc)
    return model.sanitize(created)
  }

  async listSuppliers({ page = 1, limit = 20, status, verificationStatus, search, country, category } = {}) {
    const { page: p, limit: l } = parsePagination({ page: String(page), limit: String(limit) })
    const skip = (p - 1) * l
    const filter = {}

    if (status) filter.status = status
    if (verificationStatus) filter.verificationStatus = verificationStatus
    if (country) filter.country = country
    if (category) filter.categories = category
    if (search) {
      const term = escapeRegex(search).slice(0, 100)
      filter.$or = [
        { supplierId: { $regex: term, $options: 'i' } },
        { businessName: { $regex: term, $options: 'i' } },
        { contactEmail: { $regex: term, $options: 'i' } },
        { contactName: { $regex: term, $options: 'i' } },
        { country: { $regex: term, $options: 'i' } },
        { city: { $regex: term, $options: 'i' } },
      ]
    }

    const [items, total] = await Promise.all([
      this.repository.collection
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(l)
        .toArray(),
      this.repository.collection.countDocuments(filter),
    ])

    return {
      data: items.map(model.sanitize),
      pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) },
    }
  }

  async getSupplierById(supplierId) {
    if (!ObjectId.isValid(supplierId)) return null
    const supplier = await this.repository.collection.findOne({ _id: new ObjectId(supplierId) })
    return supplier ? model.sanitize(supplier) : null
  }

  async getSupplierBySupplierId(supplierId) {
    const supplier = await this.repository.collection.findOne({ supplierId })
    return supplier ? model.sanitize(supplier) : null
  }

  async updateSupplier(supplierId, changes, adminId, adminEmail) {
    if (!ObjectId.isValid(supplierId)) return null

    const supplier = await this.repository.collection.findOne({ _id: new ObjectId(supplierId) })
    if (!supplier) return null

    const validation = model.validateSupplier(changes)
    if (!validation.valid) {
      const error = new Error('Validation failed')
      error.code = 'VALIDATION_ERROR'
      error.errors = validation.errors
      throw error
    }

    const update = { ...validation.value, updatedAt: new Date() }
    const result = await this.repository.collection.updateOne(
      { _id: new ObjectId(supplierId) },
      { $set: update },
    )
    if (result.matchedCount === 0) return null

    try {
      await this.activityLogService?.log?.({
        adminId,
        adminEmail,
        action: 'supplier.update',
        resourceType: 'supplier',
        resourceId: supplierId,
        details: { supplierId: supplier.supplierId, businessName: changes.businessName || supplier.businessName },
        ipAddress: null,
        userAgent: null,
      }).catch(() => {})
    } catch {}

    return this.getSupplierById(supplierId)
  }

  async updateSupplierStatus(supplierId, status, adminId, adminEmail) {
    if (!ObjectId.isValid(supplierId)) return null
    if (!model.SUPPLIER_STATUSES.includes(status)) return null

    const supplier = await this.repository.collection.findOne({ _id: new ObjectId(supplierId) })
    if (!supplier) return null

    const result = await this.repository.collection.updateOne(
      { _id: new ObjectId(supplierId) },
      { $set: { status, updatedAt: new Date() } },
    )
    if (result.matchedCount === 0) return null

    try {
      await this.activityLogService?.log?.({
        adminId,
        adminEmail,
        action: 'supplier.status.change',
        resourceType: 'supplier',
        resourceId: supplierId,
        details: { from: supplier.status, to: status, supplierId: supplier.supplierId },
        ipAddress: null,
        userAgent: null,
      }).catch(() => {})
    } catch {}

    return this.getSupplierById(supplierId)
  }

  async verifySupplier(supplierId, verificationStatus, notes, adminId, adminEmail) {
    if (!ObjectId.isValid(supplierId)) return null
    if (!model.VERIFICATION_STATUSES.includes(verificationStatus)) return null

    const supplier = await this.repository.collection.findOne({ _id: new ObjectId(supplierId) })
    if (!supplier) return null

    const changes = {
      verificationStatus,
      updatedAt: new Date(),
    }

    if (verificationStatus === 'approved') {
      changes.verifiedAt = new Date()
      changes.verifiedBy = adminId
      if (supplier.status !== 'suspended') changes.status = 'active'
    } else if (verificationStatus === 'rejected') {
      if (supplier.status !== 'suspended') changes.status = 'inactive'
    }

    const result = await this.repository.collection.updateOne(
      { _id: new ObjectId(supplierId) },
      { $set: changes },
    )
    if (result.matchedCount === 0) return null

    try {
      await this.activityLogService?.log?.({
        adminId,
        adminEmail,
        action: `supplier.verification.${verificationStatus}`,
        resourceType: 'supplier',
        resourceId: supplierId,
        details: {
          supplierId: supplier.supplierId,
          businessName: supplier.businessName,
          from: supplier.verificationStatus,
          to: verificationStatus,
          notes: notes || null,
        },
        ipAddress: null,
        userAgent: null,
      }).catch(() => {})
    } catch {}

    return this.getSupplierById(supplierId)
  }

  async deleteSupplier(supplierId, adminId, adminEmail) {
    if (!ObjectId.isValid(supplierId)) return null

    const supplier = await this.repository.collection.findOne({ _id: new ObjectId(supplierId) })
    if (!supplier) return null

    const result = await this.repository.collection.deleteOne({ _id: new ObjectId(supplierId) })
    if (result.deletedCount === 0) return null

    try {
      await this.activityLogService?.log?.({
        adminId,
        adminEmail,
        action: 'supplier.delete',
        resourceType: 'supplier',
        resourceId: supplierId,
        details: { supplierId: supplier.supplierId, businessName: supplier.businessName },
        ipAddress: null,
        userAgent: null,
      }).catch(() => {})
    } catch {}

    return { id: supplierId, supplierId: supplier.supplierId, businessName: supplier.businessName }
  }

  async getVerificationHistory({ supplierId, page = 1, limit = 20 } = {}) {
    if (!this.activityLogService) {
      return { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } }
    }
    const filter = { resourceType: 'supplier' }
    if (supplierId) filter.resourceId = supplierId
    return this.activityLogService.list({ page, limit, ...filter })
  }

  async listSupplierProducts({ supplierId, page = 1, limit = 20, isAvailable } = {}) {
    const { page: p, limit: l } = parsePagination({ page: String(page), limit: String(limit) })
    const skip = (p - 1) * l
    const filter = {}
    if (supplierId) filter.supplierId = supplierId
    if (isAvailable !== undefined) filter.isAvailable = isAvailable === true

    const [items, total] = await Promise.all([
      this.productRepository.collection
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(l)
        .toArray(),
      this.productRepository.collection.countDocuments(filter),
    ])
    return {
      data: items.map(productModel.sanitize),
      pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) },
    }
  }

  async createSupplierProduct(supplierId, productId, data, adminId, adminEmail) {
    const validation = productModel.validateSupplierProduct({
      ...data,
      supplierId,
      productId,
    })
    if (!validation.valid) {
      const error = new Error('Validation failed')
      error.code = 'VALIDATION_ERROR'
      error.errors = validation.errors
      throw error
    }

    const existing = await this.productRepository.findBySupplierAndProduct(supplierId, productId)
    if (existing) {
      const error = new Error('Supplier-product mapping already exists.')
      error.code = 'DUPLICATE_MAPPING'
      throw error
    }

    const created = await this.productRepository.create(validation.value)
    return productModel.sanitize(created)
  }

  async updateSupplierProduct(supplierId, productId, data, adminId, adminEmail) {
    const existing = await this.productRepository.findBySupplierAndProduct(supplierId, productId)
    if (!existing) return null

    const validation = productModel.validateSupplierProductUpdate(data)
    if (!validation.valid) {
      const error = new Error('Validation failed')
      error.code = 'VALIDATION_ERROR'
      error.errors = validation.errors
      throw error
    }

    const update = { ...validation.value, updatedAt: new Date() }
    const result = await this.productRepository.collection.updateOne(
      { supplierId, productId },
      { $set: update },
    )
    if (result.matchedCount === 0) return null

    try {
      await this.activityLogService?.log?.({
        adminId,
        adminEmail,
        action: 'supplier.product.update',
        resourceType: 'supplierProduct',
        resourceId: String(existing._id),
        details: { supplierId, productId },
        ipAddress: null,
        userAgent: null,
      }).catch(() => {})
    } catch {}

    return this.productRepository.findBySupplierAndProduct(supplierId, productId).then((m) => productModel.sanitize(m))
  }

  async recordProductVerification(supplierId, productId, verifiedBy, notes) {
    const existing = await this.productRepository.findBySupplierAndProduct(supplierId, productId)
    if (!existing) return null

    const result = await this.productRepository.collection.updateOne(
      { supplierId, productId },
      { $set: { lastVerificationAt: new Date(), lastVerifiedBy: verifiedBy, updatedAt: new Date() } },
    )
    if (result.matchedCount === 0) return null

    try {
      await this.activityLogService?.log?.({
        adminId: verifiedBy,
        adminEmail: null,
        action: 'supplier.product.verify',
        resourceType: 'supplierProduct',
        resourceId: String(existing._id),
        details: { supplierId, productId, notes: notes || null },
        ipAddress: null,
        userAgent: null,
      }).catch(() => {})
    } catch {}

    return this.productRepository.findBySupplierAndProduct(supplierId, productId).then((m) => productModel.sanitize(m))
  }

  async deleteSupplierProduct(supplierId, productId, adminId, adminEmail) {
    const existing = await this.productRepository.findBySupplierAndProduct(supplierId, productId)
    if (!existing) return null

    const result = await this.productRepository.collection.deleteOne({ supplierId, productId })
    if (result.deletedCount === 0) return null

    try {
      await this.activityLogService?.log?.({
        adminId,
        adminEmail,
        action: 'supplier.product.delete',
        resourceType: 'supplierProduct',
        resourceId: String(existing._id),
        details: { supplierId, productId },
        ipAddress: null,
        userAgent: null,
      }).catch(() => {})
    } catch {}

    return { id: String(existing._id), supplierId, productId }
  }
}
