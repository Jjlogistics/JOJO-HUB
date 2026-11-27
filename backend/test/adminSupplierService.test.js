import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { SupplierService } from '../src/services/supplierService.js'
import * as model from '../src/models/supplierModel.js'

function isObjectId(value) {
  return value instanceof ObjectId
}

function normalizeId(value) {
  if (isObjectId(value)) return value.toString()
  return value
}

function makeCollection(documents = []) {
  return {
    async insertOne(doc) {
      const id = doc._id || new ObjectId()
      documents.push({ ...doc, _id: id })
      return { insertedId: id }
    },
    find(filter = {}) {
      let items = [...documents]
      for (const [key, value] of Object.entries(filter || {})) {
        if (key === '$or') continue
        if (Array.isArray(value)) {
          const allowed = new Set(value.map((v) => String(v)))
          items = items.filter((doc) => allowed.has(String(doc[key])))
        } else if (value && typeof value === 'object') {
          let match = true
          for (const [op, operand] of Object.entries(value)) {
            if (op === '$regex') {
              const re = new RegExp(operand, 'i')
              items = items.filter((doc) => re.test(String(doc[key] || '')))
            } else if (op === '$options') {
              continue
            } else if (op === '$eq') {
              items = items.filter((doc) => String(doc[key]) === String(operand))
            } else {
              items = items.filter((doc) => String(doc[key]) === String(value))
            }
          }
        } else {
          items = items.filter((doc) => String(doc[key]) === String(value))
        }
      }
      if (filter.$or) {
        const orItems = []
        for (const clause of filter.$or) {
          for (const doc of documents) {
            let match = true
            for (const [key, value] of Object.entries(clause)) {
              const pattern = new RegExp(value.$regex, 'i')
              if (!pattern.test(String(doc[key] || ''))) match = false
            }
            if (match) orItems.push(doc)
          }
        }
        items = orItems
      }
      let chain = {
        sort() { return chain },
        skip() { return chain },
        limit() { return chain },
        async toArray() { return items },
        async count() { return items.length },
      }
      return chain
    },
    async findOne(filter = {}) {
      for (const doc of documents) {
        let match = true
        for (const [key, value] of Object.entries(filter)) {
          if (String(doc[key]) !== String(value)) { match = false; break }
        }
        if (match) return { ...doc }
      }
      return null
    },
    async countDocuments(filter = {}) {
      let items = [...documents]
      for (const [key, value] of Object.entries(filter)) {
        if (Array.isArray(value)) {
          const allowed = new Set(value.map((v) => String(v)))
          items = items.filter((doc) => allowed.has(String(doc[key])))
        } else if (value && typeof value === 'object') {
          let match = true
          for (const [op, operand] of Object.entries(value)) {
            if (op === '$regex') {
              const re = new RegExp(operand, 'i')
              items = items.filter((doc) => re.test(String(doc[key] || '')))
            } else if (op === '$eq') {
              items = items.filter((doc) => String(doc[key]) === String(operand))
            } else {
              items = items.filter((doc) => String(doc[key]) === String(value))
            }
          }
        } else {
          items = items.filter((doc) => String(doc[key]) === String(value))
        }
      }
      return items.length
    },
    async updateOne(filter, update) {
      let matched = 0
      for (const doc of documents) {
        let match = true
        for (const [key, value] of Object.entries(filter)) {
          if (String(doc[key]) !== String(value)) { match = false; break }
        }
        if (match) {
          matched += 1
          if (update.$set) {
            for (const [key, value] of Object.entries(update.$set)) {
              doc[key] = value
            }
          }
        }
      }
      return { matchedCount: matched, modifiedCount: matched }
    },
    async deleteOne(filter) {
      const before = documents.length
      const idx = documents.findIndex((doc) => {
        for (const [key, value] of Object.entries(filter)) {
          if (String(doc[key]) !== String(value)) return false
        }
        return true
      })
      if (idx >= 0) documents.splice(idx, 1)
      return { deletedCount: before - documents.length }
    },
    async createIndex() { return 'index' },
    async listIndexes() { return [] },
  }
}

function makeRepository(documents = []) {
  const collection = makeCollection(documents)
  let counter = 0
  return {
    collection,
    async generateSupplierId() {
      counter += 1
      return `SUP-${String(counter).padStart(6, '0')}`
    },
    async create(doc) {
      const result = await collection.insertOne(doc)
      return { ...doc, _id: result.insertedId }
    },
  }
}

function makeProductRepository(documents = []) {
  const collection = makeCollection(documents)
  return {
    collection,
    async findBySupplierAndProduct(supplierId, productId) {
      for (const doc of documents) {
        if (doc.supplierId === supplierId && doc.productId === productId) {
          return doc
        }
      }
      return null
    },
    async create(doc) {
      const result = await collection.insertOne(doc)
      return { ...doc, _id: result.insertedId }
    },
  }
}

function makeActivityLogService() {
  const logs = []
  return {
    logs,
    async log(entry) { logs.push(entry); return { insertedId: 'log-' + logs.length } },
    async list({ page = 1, limit = 20, resourceType, resourceId } = {}) {
      let filtered = logs
      if (resourceType) filtered = filtered.filter((l) => l.resourceType === resourceType)
      if (resourceId) filtered = filtered.filter((l) => l.resourceId === resourceId)
      const total = filtered.length
      const pageItems = filtered.slice((page - 1) * limit, page * limit)
      return {
        items: pageItems.map((l) => ({ ...l, id: String(l._id || 'log') })),
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      }
    },
  }
}

function baseSupplier() {
  return {
    businessName: 'Acme Goods Co.',
    contactName: 'Jane Doe',
    contactEmail: 'jane@acme.example.com',
    country: 'US',
    city: 'Chicago',
    categories: ['general'],
    productTypes: ['electronics'],
  }
}

test('service registers a supplier and generates a supplier id', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  const created = await service.createSupplier(baseSupplier())
  assert.equal(created.businessName, 'Acme Goods Co.')
  assert.equal(created.status, 'active')
  assert.equal(created.verificationStatus, 'pending')
  assert.match(created.supplierId, /^SUP-\d{6}$/)
  assert.equal(created.verifiedAt, null)
  assert.equal(created.verifiedBy, null)
})

test('service rejects supplier with missing business name', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  await assert.rejects(
    service.createSupplier({ businessName: '' }),
    { code: 'VALIDATION_ERROR' }
  )
})

test('service lists suppliers with pagination and filters', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  await service.createSupplier({ ...baseSupplier(), businessName: 'Alpha Supplies', status: 'active', verificationStatus: 'approved', country: 'US' })
  await service.createSupplier({ ...baseSupplier(), businessName: 'Beta Ltd', status: 'inactive', verificationStatus: 'pending', country: 'NG' })
  await service.createSupplier({ ...baseSupplier(), businessName: 'Gamma Co', status: 'suspended', verificationStatus: 'rejected', country: 'US' })

  const all = await service.listSuppliers({ page: 1, limit: 10 })
  assert.equal(all.data.length, 3)
  assert.equal(all.pagination.total, 3)

  const active = await service.listSuppliers({ status: 'active' })
  assert.equal(active.data.length, 1)
  assert.equal(active.data[0].businessName, 'Alpha Supplies')

  const pending = await service.listSuppliers({ verificationStatus: 'pending' })
  assert.equal(pending.data.length, 1)

  const us = await service.listSuppliers({ country: 'US' })
  assert.equal(us.data.length, 2)

  const search = await service.listSuppliers({ search: 'beta' })
  assert.equal(search.data.length, 1)
  assert.equal(search.data[0].businessName, 'Beta Ltd')
})

test('service retrieves a supplier by id', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  const created = await service.createSupplier(baseSupplier())
  const fetched = await service.getSupplierById(created.id)
  assert.ok(fetched)
  assert.equal(fetched.supplierId, created.supplierId)
  assert.equal(await service.getSupplierById('000000000000000000000000'), null)
})

test('service updates supplier information', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const activityLog = makeActivityLogService()
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo, activityLogService: activityLog })
  const created = await service.createSupplier(baseSupplier())
  const updated = await service.updateSupplier(created.id, { businessName: 'Updated Co', description: 'New description' }, 'admin-1', 'admin@example.com')
  assert.ok(updated)
  assert.equal(updated.businessName, 'Updated Co')
  assert.equal(updated.description, 'New description')
  assert.equal(activityLog.logs.length, 1)
  assert.equal(activityLog.logs[0].action, 'supplier.update')
})

test('service rejects invalid update', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  const created = await service.createSupplier(baseSupplier())
  await assert.rejects(
    service.updateSupplier(created.id, { businessName: '' }, 'admin-1', 'admin@example.com'),
    { code: 'VALIDATION_ERROR' }
  )
  assert.equal(await service.updateSupplier('000000000000000000000000', { businessName: 'X' }, 'admin-1', 'admin@example.com'), null)
})

test('service changes supplier status (activate, suspend, deactivate)', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const activityLog = makeActivityLogService()
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo, activityLogService: activityLog })
  const created = await service.createSupplier({ ...baseSupplier(), status: 'active' })

  const suspended = await service.updateSupplierStatus(created.id, 'suspended', 'admin-1', 'admin@example.com')
  assert.equal(suspended.status, 'suspended')

  const reactivated = await service.updateSupplierStatus(created.id, 'active', 'admin-1', 'admin@example.com')
  assert.equal(reactivated.status, 'active')

  const deactivated = await service.updateSupplierStatus(created.id, 'inactive', 'admin-1', 'admin@example.com')
  assert.equal(deactivated.status, 'inactive')

  assert.equal(activityLog.logs.length, 3)
  assert.equal(activityLog.logs[0].action, 'supplier.status.change')
  assert.equal(activityLog.logs[0].details.from, 'active')
  assert.equal(activityLog.logs[0].details.to, 'suspended')
})

test('service rejects invalid status change', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  const created = await service.createSupplier(baseSupplier())
  assert.equal(await service.updateSupplierStatus(created.id, 'archived', 'admin-1', 'admin@example.com'), null)
})

test('service approves, rejects, and reopens supplier verification', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const activityLog = makeActivityLogService()
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo, activityLogService: activityLog })
  const created = await service.createSupplier({ ...baseSupplier(), verificationStatus: 'pending', status: 'inactive' })

  const approved = await service.verifySupplier(created.id, 'approved', 'Looks good.', 'admin-1', 'admin@example.com')
  assert.equal(approved.verificationStatus, 'approved')
  assert.equal(approved.status, 'active')
  assert.ok(approved.verifiedAt)
  assert.equal(approved.verifiedBy, 'admin-1')

  const rejected = await service.verifySupplier(created.id, 'rejected', 'Not eligible.', 'admin-1', 'admin@example.com')
  assert.equal(rejected.verificationStatus, 'rejected')
  assert.equal(rejected.status, 'inactive')

  const pending = await service.verifySupplier(created.id, 'pending', 'Resubmitted.', 'admin-1', 'admin@example.com')
  assert.equal(pending.verificationStatus, 'pending')
  assert.equal(pending.status, 'inactive')

  assert.equal(activityLog.logs.length, 3)
  assert.equal(activityLog.logs[0].action, 'supplier.verification.approved')
  assert.equal(activityLog.logs[1].action, 'supplier.verification.rejected')
  assert.equal(activityLog.logs[2].action, 'supplier.verification.pending')
})

test('service rejects invalid verification decision', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  const created = await service.createSupplier(baseSupplier())
  assert.equal(await service.verifySupplier(created.id, 'archived', 'x', 'admin-1', 'admin@example.com'), null)
  assert.equal(await service.verifySupplier('000000000000000000000000', 'approved', 'x', 'admin-1', 'admin@example.com'), null)
})

test('service deletes a supplier', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const activityLog = makeActivityLogService()
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo, activityLogService: activityLog })
  const created = await service.createSupplier(baseSupplier())
  const deleted = await service.deleteSupplier(created.id, 'admin-1', 'admin@example.com')
  assert.ok(deleted)
  assert.equal(deleted.supplierId, created.supplierId)
  assert.equal(await service.getSupplierById(created.id), null)
  assert.equal(activityLog.logs[0].action, 'supplier.delete')
})

test('service returns null when deleting missing supplier', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  assert.equal(await service.deleteSupplier('000000000000000000000000', 'admin-1', 'admin@example.com'), null)
})

test('service creates supplier-product mapping', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  const mapping = await service.createSupplierProduct('sup-1', 'prod-1', { supplierReferenceId: 'REF-001', priceKobo: 15000, currency: 'NGN', isAvailable: true, availabilityNotes: 'In stock' }, 'admin-1', 'admin@example.com')
  assert.equal(mapping.supplierId, 'sup-1')
  assert.equal(mapping.productId, 'prod-1')
  assert.equal(mapping.supplierReferenceId, 'REF-001')
  assert.equal(mapping.priceKobo, 15000)
  assert.equal(mapping.isAvailable, true)
  assert.equal(mapping.lastVerificationAt, null)
})

test('service rejects duplicate supplier-product mapping', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  await service.createSupplierProduct('sup-1', 'prod-1', { priceKobo: 1000 }, 'admin-1', 'admin@example.com')
  await assert.rejects(
    service.createSupplierProduct('sup-1', 'prod-1', { priceKobo: 2000 }, 'admin-1', 'admin@example.com'),
    { code: 'DUPLICATE_MAPPING' }
  )
})

test('service rejects invalid supplier-product data', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  await assert.rejects(
    service.createSupplierProduct('sup-1', 'prod-1', { priceKobo: -5 }, 'admin-1', 'admin@example.com'),
    { code: 'VALIDATION_ERROR' }
  )
})

test('service updates supplier-product mapping and records verification', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  await service.createSupplierProduct('sup-1', 'prod-1', { priceKobo: 1000, isAvailable: true }, 'admin-1', 'admin@example.com')

  const updated = await service.updateSupplierProduct('sup-1', 'prod-1', { priceKobo: 2000, isAvailable: false }, 'admin-1', 'admin@example.com')
  assert.ok(updated)
  assert.equal(updated.priceKobo, 2000)
  assert.equal(updated.isAvailable, false)

  const verified = await service.recordProductVerification('sup-1', 'prod-1', 'admin-1', 'Checked stock.')
  assert.ok(verified)
  assert.ok(verified.lastVerificationAt)
  assert.equal(verified.lastVerifiedBy, 'admin-1')

  assert.equal(await service.updateSupplierProduct('sup-1', 'missing', { priceKobo: 1 }, 'admin-1', 'admin@example.com'), null)
  assert.equal(await service.recordProductVerification('sup-1', 'missing', 'admin-1', 'x'), null)
})

test('service deletes supplier-product mapping', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  await service.createSupplierProduct('sup-1', 'prod-1', { priceKobo: 1000 }, 'admin-1', 'admin@example.com')
  const deleted = await service.deleteSupplierProduct('sup-1', 'prod-1', 'admin-1', 'admin@example.com')
  assert.ok(deleted)
  assert.equal(deleted.supplierId, 'sup-1')
  assert.equal(deleted.productId, 'prod-1')
  assert.equal(await service.deleteSupplierProduct('sup-1', 'missing', 'admin-1', 'admin@example.com'), null)
})

test('service lists supplier products with availability filter', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  await service.createSupplierProduct('sup-1', 'prod-1', { priceKobo: 1000, isAvailable: true }, 'admin-1', 'admin@example.com')
  await service.createSupplierProduct('sup-1', 'prod-2', { priceKobo: 2000, isAvailable: false }, 'admin-1', 'admin@example.com')
  await service.createSupplierProduct('sup-2', 'prod-3', { priceKobo: 3000, isAvailable: true }, 'admin-1', 'admin@example.com')

  const all = await service.listSupplierProducts({ supplierId: 'sup-1' })
  assert.equal(all.data.length, 2)

  const available = await service.listSupplierProducts({ supplierId: 'sup-1', isAvailable: true })
  assert.equal(available.data.length, 1)
  assert.equal(available.data[0].productId, 'prod-1')
})

test('service retrieves verification history from activity log', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const activityLog = makeActivityLogService()
  await activityLog.log({ adminId: 'a1', adminEmail: 'a@example.com', action: 'supplier.verification.approved', resourceType: 'supplier', resourceId: 'sup-1', details: { from: 'pending', to: 'approved' } })
  await activityLog.log({ adminId: 'a2', adminEmail: 'b@example.com', action: 'supplier.update', resourceType: 'supplier', resourceId: 'sup-2', details: {} })
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo, activityLogService: activityLog })

  const history = await service.getVerificationHistory({ supplierId: 'sup-1' })
  assert.equal(history.items.length, 1)
  assert.equal(history.items[0].action, 'supplier.verification.approved')

  const all = await service.getVerificationHistory({})
  assert.equal(all.items.length, 2)
})

test('service returns empty history when no activity log service', async () => {
  const repo = makeRepository([])
  const productRepo = makeProductRepository([])
  const service = new SupplierService({ supplierRepository: repo, supplierProductRepository: productRepo })
  const history = await service.getVerificationHistory({ supplierId: 'sup-1' })
  assert.equal(history.items.length, 0)
  assert.equal(history.pagination.total, 0)
})
