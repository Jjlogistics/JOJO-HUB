import { ObjectId } from 'mongodb'
import { BaseRepository } from './baseRepository.js'
import * as model from '../models/productModel.js'

export class ProductRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }

  async findPublished(filter = {}, options = {}, session) {
    return this.collection.find(
      { ...filter, status: 'published' },
      { ...(options || {}), ...(session ? { session } : {}) },
    ).toArray()
  }

  async findPublishedOne(filter = {}, session) {
    return this.collection.findOne(
      { ...filter, status: 'published' },
      session ? { session } : undefined,
    )
  }

  async findVerificationQueue(filter = {}, options = {}, session) {
    return this.collection.find(
      { ...filter, status: { $ne: 'archived' }, verificationStatus: { $ne: 'verified' } },
      { ...(options || {}), ...(session ? { session } : {}) },
    ).toArray()
  }

  async findUnverified(options = {}, session) {
    return this.findVerificationQueue({}, options, session)
  }

  async findBySupplierId(supplierId, options = {}, session) {
    if (!supplierId || typeof supplierId !== 'string') return []
    return this.collection.find(
      { supplierId, status: { $ne: 'archived' } },
      { ...(options || {}), ...(session ? { session } : {}) },
    ).toArray()
  }

  async updateVerificationStatus(id, { verificationStatus, verifiedBy, verifiedAt, rejectionReason, inspectionNotes }, session) {
    if (!model.VERIFICATION_STATUSES.includes(verificationStatus)) {
      throw new Error('Invalid verification status')
    }
    const changes = {
      verificationStatus,
      updatedBy: verifiedBy,
      updatedAt: new Date(),
    }
    if (verificationStatus === 'verified') {
      changes.verifiedAt = verifiedAt || new Date()
      changes.verifiedBy = verifiedBy
    }
    if (verificationStatus === 'rejected') {
      changes.rejectionReason = rejectionReason
    }
    if (inspectionNotes !== undefined) {
      changes.inspectionNotes = inspectionNotes
    }
    return super.updateById(id, changes, session)
  }

  async bulkUpdateVerificationStatus(ids, { verificationStatus, verifiedBy, verifiedAt, rejectionReason, inspectionNotes }, session) {
    if (!model.VERIFICATION_STATUSES.includes(verificationStatus)) {
      throw new Error('Invalid verification status')
    }
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new Error('Product IDs array is required')
    }
    const objectIds = ids.map(id => {
      if (ObjectId.isValid(id)) return new ObjectId(id)
      throw new Error(`Invalid product ID: ${id}`)
    })
    const changes = {
      verificationStatus,
      updatedBy: verifiedBy,
      updatedAt: new Date(),
    }
    if (verificationStatus === 'verified') {
      changes.verifiedAt = verifiedAt || new Date()
      changes.verifiedBy = verifiedBy
    }
    if (verificationStatus === 'rejected') {
      changes.rejectionReason = rejectionReason
    }
    if (inspectionNotes !== undefined) {
      changes.inspectionNotes = inspectionNotes
    }
    const result = await this.collection.updateMany(
      { _id: { $in: objectIds } },
      { $set: changes },
      session ? { session } : undefined,
    )
    return { modifiedCount: result.modifiedCount, matchedCount: result.matchedCount }
  }

  async findAdminByIdentifier(identifier, session) {
    if (typeof identifier !== 'string' || !identifier.trim()) return null
    const value = identifier.trim()
    if (ObjectId.isValid(value)) {
      const byObjectId = await this.findById(value, session)
      if (byObjectId) return byObjectId
    }
    return this.collection.findOne(
      { $or: [{ id: value }, { firebaseProductId: value }] },
      session ? { session } : undefined,
    )
  }

  async create(doc, session) {
    const result = model.validate(doc)
    if (!result.valid) throw new Error(`Invalid product document: ${result.errors.join('; ')}`)
    return super.create(result.value, session)
  }

  async updateById(id, changes, session) {
    if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
      throw new Error('Invalid product changes.')
    }
    const existing = await this.findById(id, session)
    if (!existing) return null
    const result = model.validate({ ...existing, ...changes })
    if (!result.valid) throw new Error(`Invalid product document: ${result.errors.join('; ')}`)
    const { _id, ...validatedChanges } = result.value
    return super.updateById(id, validatedChanges, session)
  }
}
