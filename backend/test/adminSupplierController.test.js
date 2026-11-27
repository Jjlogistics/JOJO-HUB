import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAdminSupplierController } from '../src/controllers/adminSupplierController.js'

function mockResponse() {
  return {
    statusCode: 200,
    status: function (code) { this.statusCode = code; return this },
    json: function (body) { this.body = body; return this },
  }
}

function stubAdminSupplierService(overrides = {}) {
  const calls = []
  return {
    calls,
    listSuppliers: async (opts) => {
      calls.push({ method: 'listSuppliers', opts })
      return overrides.listSuppliers ?? {
        data: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
      }
    },
    getSupplierById: async (supplierId) => {
      calls.push({ method: 'getSupplierById', supplierId })
      return overrides.getSupplierById ?? null
    },
    createSupplier: async (input) => {
      calls.push({ method: 'createSupplier', input })
      return overrides.createSupplier ?? { id: 'sup-1', supplierId: 'SUP-123456', businessName: input.businessName }
    },
    updateSupplier: async (supplierId, changes, adminId, adminEmail) => {
      calls.push({ method: 'updateSupplier', supplierId, changes, adminId, adminEmail })
      return overrides.updateSupplier ?? null
    },
    updateSupplierStatus: async (supplierId, status, adminId, adminEmail) => {
      calls.push({ method: 'updateSupplierStatus', supplierId, status, adminId, adminEmail })
      return overrides.updateSupplierStatus ?? null
    },
    verifySupplier: async (supplierId, verificationStatus, notes, adminId, adminEmail) => {
      calls.push({ method: 'verifySupplier', supplierId, verificationStatus, notes, adminId, adminEmail })
      return overrides.verifySupplier ?? null
    },
    deleteSupplier: async (supplierId, adminId, adminEmail) => {
      calls.push({ method: 'deleteSupplier', supplierId, adminId, adminEmail })
      return overrides.deleteSupplier ?? null
    },
    getVerificationHistory: async (opts) => {
      calls.push({ method: 'getVerificationHistory', opts })
      return overrides.getVerificationHistory ?? { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } }
    },
  }
}

function adminReq(overrides = {}) {
  return {
    admin: { id: 'admin-1', email: 'admin@example.com', role: 'ADMIN', permissions: ['suppliers:read', 'suppliers:write', 'suppliers:delete'] },
    query: {},
    params: {},
    body: {},
    ...overrides,
  }
}

const VALID_SUPPLIER_ID = '000000000000000000000001'

test('list suppliers returns all suppliers with pagination', async () => {
  const service = stubAdminSupplierService({
    listSuppliers: {
      data: [{ id: 'sup-1', supplierId: 'SUP-123456', businessName: 'Acme', status: 'active' }],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    },
  })
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.list(adminReq({ query: { status: 'active', search: 'acme' } }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.length, 1)
  assert.equal(service.calls[0].opts.status, 'active')
  assert.equal(service.calls[0].opts.search, 'acme')
})

test('list suppliers requires administrator authentication', async () => {
  const service = stubAdminSupplierService()
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.list({ query: {} }, res)
  assert.equal(res.statusCode, 401)
  assert.equal(res.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('get supplier rejects invalid supplier id', async () => {
  const service = stubAdminSupplierService()
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.get(adminReq({ params: { supplierId: 'bad-id' } }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'INVALID_SUPPLIER_ID')
})

test('get supplier returns supplier detail', async () => {
  const service = stubAdminSupplierService({
    getSupplierById: {
      id: 'sup-1',
      supplierId: 'SUP-123456',
      businessName: 'Acme Goods Co.',
      status: 'active',
      verificationStatus: 'approved',
    },
  })
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.get(adminReq({ params: { supplierId: VALID_SUPPLIER_ID } }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.supplierId, 'SUP-123456')
})

test('get supplier returns 404 when not found', async () => {
  const service = stubAdminSupplierService({ getSupplierById: null })
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.get(adminReq({ params: { supplierId: VALID_SUPPLIER_ID } }), res)
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'SUPPLIER_NOT_FOUND')
})

test('create supplier requires administrator authentication', async () => {
  const service = stubAdminSupplierService()
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.create({ body: { businessName: 'Test' } }, res)
  assert.equal(res.statusCode, 401)
})

test('create supplier returns created supplier', async () => {
  const service = stubAdminSupplierService({
    createSupplier: { id: 'sup-1', supplierId: 'SUP-123456', businessName: 'Acme Goods Co.' },
  })
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.create(
    adminReq({ body: { businessName: 'Acme Goods Co.', contactEmail: 'jane@acme.example.com' } }),
    res,
  )
  assert.equal(res.statusCode, 201)
  assert.equal(res.body.data.supplierId, 'SUP-123456')
  assert.equal(service.calls[0].input.businessName, 'Acme Goods Co.')
})

test('update supplier requires administrator authentication', async () => {
  const service = stubAdminSupplierService()
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.update({ params: { supplierId: VALID_SUPPLIER_ID }, body: {} }, res)
  assert.equal(res.statusCode, 401)
})

test('update supplier rejects invalid supplier id', async () => {
  const service = stubAdminSupplierService()
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.update(
    adminReq({ params: { supplierId: 'bad' }, body: { businessName: 'Test' } }),
    res,
  )
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'INVALID_SUPPLIER_ID')
})

test('update supplier updates supplier data', async () => {
  const service = stubAdminSupplierService({
    updateSupplier: {
      id: 'sup-1',
      supplierId: 'SUP-123456',
      businessName: 'Updated Goods Co.',
      status: 'active',
    },
  })
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.update(
    adminReq({
      params: { supplierId: VALID_SUPPLIER_ID },
      body: { businessName: 'Updated Goods Co.' },
    }),
    res,
  )
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.businessName, 'Updated Goods Co.')
  assert.equal(service.calls[0].adminId, 'admin-1')
})

test('update supplier returns 404 when not found', async () => {
  const service = stubAdminSupplierService({ updateSupplier: null })
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.update(
    adminReq({ params: { supplierId: VALID_SUPPLIER_ID }, body: { businessName: 'Test' } }),
    res,
  )
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'SUPPLIER_NOT_FOUND')
})

test('update supplier status requires administrator authentication', async () => {
  const service = stubAdminSupplierService()
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.updateStatus({ params: { supplierId: VALID_SUPPLIER_ID }, body: {} }, res)
  assert.equal(res.statusCode, 401)
})

test('update supplier status rejects missing status', async () => {
  const service = stubAdminSupplierService()
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.updateStatus(adminReq({ params: { supplierId: VALID_SUPPLIER_ID }, body: {} }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'STATUS_REQUIRED')
})

test('update supplier status changes supplier status', async () => {
  const service = stubAdminSupplierService({
    updateSupplierStatus: {
      id: 'sup-1',
      supplierId: 'SUP-123456',
      status: 'suspended',
    },
  })
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.updateStatus(
    adminReq({ params: { supplierId: VALID_SUPPLIER_ID }, body: { status: 'suspended' } }),
    res,
  )
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.status, 'suspended')
  assert.equal(service.calls[0].adminId, 'admin-1')
  assert.equal(service.calls[0].status, 'suspended')
})

test('verify supplier requires administrator authentication', async () => {
  const service = stubAdminSupplierService()
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.verify({ params: { supplierId: VALID_SUPPLIER_ID }, body: {} }, res)
  assert.equal(res.statusCode, 401)
})

test('verify supplier rejects missing verification status', async () => {
  const service = stubAdminSupplierService()
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.verify(adminReq({ params: { supplierId: VALID_SUPPLIER_ID }, body: {} }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'VERIFICATION_STATUS_REQUIRED')
})

test('verify supplier approves a supplier', async () => {
  const service = stubAdminSupplierService({
    verifySupplier: {
      id: 'sup-1',
      supplierId: 'SUP-123456',
      verificationStatus: 'approved',
      status: 'active',
    },
  })
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.verify(
    adminReq({
      params: { supplierId: VALID_SUPPLIER_ID },
      body: { verificationStatus: 'approved', notes: 'Looks good.' },
    }),
    res,
  )
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.verificationStatus, 'approved')
  assert.equal(service.calls[0].verificationStatus, 'approved')
  assert.equal(service.calls[0].adminId, 'admin-1')
})

test('verify supplier rejects a supplier', async () => {
  const service = stubAdminSupplierService({
    verifySupplier: {
      id: 'sup-1',
      supplierId: 'SUP-123456',
      verificationStatus: 'rejected',
      status: 'inactive',
    },
  })
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.verify(
    adminReq({
      params: { supplierId: VALID_SUPPLIER_ID },
      body: { verificationStatus: 'rejected', notes: 'Not eligible.' },
    }),
    res,
  )
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.verificationStatus, 'rejected')
})

test('delete supplier requires administrator authentication', async () => {
  const service = stubAdminSupplierService()
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.delete({ params: { supplierId: VALID_SUPPLIER_ID } }, res)
  assert.equal(res.statusCode, 401)
})

test('delete supplier rejects invalid supplier id', async () => {
  const service = stubAdminSupplierService()
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.delete(adminReq({ params: { supplierId: 'bad' } }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'INVALID_SUPPLIER_ID')
})

test('delete supplier deletes a supplier', async () => {
  const service = stubAdminSupplierService({
    deleteSupplier: { id: 'sup-1', supplierId: 'SUP-123456', businessName: 'Acme Goods Co.' },
  })
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.delete(adminReq({ params: { supplierId: VALID_SUPPLIER_ID } }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(service.calls[0].adminId, 'admin-1')
})

test('delete supplier returns 404 when not found', async () => {
  const service = stubAdminSupplierService({ deleteSupplier: null })
  const controller = createAdminSupplierController({ supplierService: service })
  const res = mockResponse()
  await controller.delete(adminReq({ params: { supplierId: VALID_SUPPLIER_ID } }), res)
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'SUPPLIER_NOT_FOUND')
})
