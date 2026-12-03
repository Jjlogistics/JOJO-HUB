import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createCustomerRefundRoutes } from '../src/routes/customerRefundRoutes.js'
import { createCustomerDisputeRoutes } from '../src/routes/customerDisputeRoutes.js'
import { createAdminRefundRoutes } from '../src/routes/adminRefundRoutes.js'
import { createAdminDisputeRoutes } from '../src/routes/adminDisputeRoutes.js'
import { createAdminSupplierRoutes } from '../src/routes/adminSupplierRoutes.js'
import { createAdminTicketRoutes } from '../src/routes/adminTicketRoutes.js'
import { createAdminActivityRoutes } from '../src/routes/adminActivityRoutes.js'

const db = { collection: () => ({}) }

const customerAuth = (req, res, next) => {
  req.user = { id: 'customer-1' }
  next()
}

const adminAuth = (req, res, next) => {
  req.admin = { id: 'admin-1', role: 'SUPER_ADMIN' }
  next()
}

async function withServer(app, run) {
  const server = await new Promise((resolve) => {
    const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer))
  })
  try {
    await run(`http://127.0.0.1:${server.address().port}`)
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
  }
}

async function expectMountedGet(prefix, router, path = '') {
  const app = express()
  app.use(prefix, router)
  await withServer(app, async (base) => {
    const response = await fetch(`${base}${prefix}${path}`)
    assert.equal(response.status, 200, `${prefix}${path} should be connected to its route`)
  })
}

test('customer refund endpoint matches its frontend base path', async () => {
  const router = createCustomerRefundRoutes(db, {
    authenticate: customerAuth,
    refundRepository: {},
    orderRepository: {},
    refundService: {
      async listForCustomer() {
        return { items: [], page: 1, limit: 20, total: 0 }
      },
    },
  })
  await expectMountedGet('/api/customer/refunds', router)
})

test('customer dispute endpoint matches its frontend base path', async () => {
  const router = createCustomerDisputeRoutes(db, {
    authenticate: customerAuth,
    disputeRepository: {},
    orderRepository: {},
    disputeService: {
      async listForCustomer() {
        return { items: [], page: 1, limit: 20, total: 0 }
      },
    },
  })
  await expectMountedGet('/api/customer/disputes', router)
})

test('admin refund endpoint matches its frontend base path', async () => {
  const router = createAdminRefundRoutes(db, {
    authenticate: adminAuth,
    refundRepository: {},
    refundService: { async listAll() { return { data: [] } } },
  })
  await expectMountedGet('/api/admin/refunds', router)
})

test('admin dispute endpoint matches its frontend base path', async () => {
  const router = createAdminDisputeRoutes(db, {
    authenticate: adminAuth,
    disputeRepository: {},
    disputeService: { async listAll() { return { data: [] } } },
  })
  await expectMountedGet('/api/admin/disputes', router)
})

test('admin supplier endpoint matches its frontend base path', async () => {
  const router = createAdminSupplierRoutes(db, {
    authenticate: adminAuth,
    supplierRepository: {},
    supplierProductRepository: {},
    supplierService: { async listSuppliers() { return { data: [] } } },
  })
  await expectMountedGet('/api/admin/suppliers', router)
})

test('admin ticket endpoint matches its frontend support path', async () => {
  const router = createAdminTicketRoutes(db, {
    authenticate: adminAuth,
    ticketRepository: {},
    ticketService: { async listAllTickets() { return { data: [] } } },
  })
  await expectMountedGet('/api/admin/support', router, '/tickets')
})

test('admin activity endpoint matches its frontend path', async () => {
  const router = createAdminActivityRoutes(db, {
    authenticate: adminAuth,
    activityLogService: {
      async list() {
        return { items: [], pagination: { page: 1, limit: 50, total: 0 } }
      },
    },
  })
  await expectMountedGet('/api/admin/activity', router)
})
