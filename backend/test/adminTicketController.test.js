import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAdminTicketController } from '../src/controllers/adminTicketController.js'

function mockResponse() {
  return {
    statusCode: 200,
    status: function (code) { this.statusCode = code; return this },
    json: function (body) { this.body = body; return this },
  }
}

function stubAdminTicketService(overrides = {}) {
  const calls = []
  return {
    calls,
    listAllTickets: async (opts) => {
      calls.push({ method: 'listAllTickets', opts })
      return overrides.listAllTickets ?? {
        data: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
      }
    },
    getTicketById: async (ticketId) => {
      calls.push({ method: 'getTicketById', ticketId })
      return overrides.getTicketById ?? null
    },
    addAdminMessage: async (ticketId, input) => {
      calls.push({ method: 'addAdminMessage', ticketId, input })
      return overrides.addAdminMessage ?? {
        _id: 'msg-1',
        senderType: 'admin',
        message: input.message,
        createdAt: new Date(),
      }
    },
    updateTicketStatus: async (ticketId, status, adminId, adminEmail) => {
      calls.push({ method: 'updateTicketStatus', ticketId, status, adminId, adminEmail })
      return overrides.updateTicketStatus ?? null
    },
    assignTicket: async (ticketId, adminId, adminName, assigningAdminId) => {
      calls.push({ method: 'assignTicket', ticketId, adminId, adminName, assigningAdminId })
      return overrides.assignTicket ?? null
    },
  }
}

function adminReq(overrides = {}) {
  return {
    admin: { id: 'admin-1', email: 'admin@example.com', role: 'ADMIN', permissions: ['tickets:read', 'tickets:write'] },
    query: {},
    params: {},
    body: {},
    ...overrides,
  }
}

const VALID_TICKET_ID = '000000000000000000000001'

test('list tickets returns all tickets with pagination', async () => {
  const service = stubAdminTicketService({
    listAllTickets: {
      data: [{ id: 'ticket-1', status: 'open' }],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    },
  })
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.list(adminReq({ query: { status: 'open', search: 'billing' } }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.length, 1)
  assert.equal(service.calls[0].opts.status, 'open')
  assert.equal(service.calls[0].opts.search, 'billing')
})

test('list tickets requires administrator authentication', async () => {
  const service = stubAdminTicketService()
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.list({ query: {} }, res)
  assert.equal(res.statusCode, 401)
  assert.equal(res.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('get ticket rejects invalid ticket id', async () => {
  const service = stubAdminTicketService()
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.get(adminReq({ params: { ticketId: 'bad-id' } }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'INVALID_TICKET_ID')
})

test('get ticket returns ticket detail', async () => {
  const service = stubAdminTicketService({
    getTicketById: {
      id: 'ticket-1',
      ticketNumber: 'JHS-123456',
      status: 'open',
      subject: 'Help',
      customerEmail: 'customer@example.com',
    },
  })
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.get(adminReq({ params: { ticketId: VALID_TICKET_ID } }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.ticketNumber, 'JHS-123456')
})

test('get ticket returns 404 when not found', async () => {
  const service = stubAdminTicketService({ getTicketById: null })
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.get(adminReq({ params: { ticketId: VALID_TICKET_ID } }), res)
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'TICKET_NOT_FOUND')
})

test('admin reply requires administrator authentication', async () => {
  const service = stubAdminTicketService()
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.reply({ params: { ticketId: VALID_TICKET_ID }, body: {} }, res)
  assert.equal(res.statusCode, 401)
})

test('admin reply rejects invalid ticket id', async () => {
  const service = stubAdminTicketService()
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.reply(
    adminReq({ params: { ticketId: 'bad' }, body: { message: 'hi' } }),
    res,
  )
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'INVALID_TICKET_ID')
})

test('admin reply creates an admin message', async () => {
  const service = stubAdminTicketService({
    addAdminMessage: { _id: 'msg-1', senderType: 'admin', message: 'We are looking into this.' },
  })
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.reply(
    adminReq({ params: { ticketId: VALID_TICKET_ID }, body: { message: 'We are looking into this.' } }),
    res,
  )
  assert.equal(res.statusCode, 201)
  assert.equal(res.body.data.senderType, 'admin')
  assert.equal(service.calls[0].input.senderId, 'admin-1')
})

test('update status requires administrator authentication', async () => {
  const service = stubAdminTicketService()
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.updateStatus({ params: { ticketId: VALID_TICKET_ID }, body: {} }, res)
  assert.equal(res.statusCode, 401)
})

test('update status rejects invalid ticket id', async () => {
  const service = stubAdminTicketService()
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.updateStatus(
    adminReq({ params: { ticketId: 'bad' }, body: { status: 'resolved' } }),
    res,
  )
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'INVALID_TICKET_ID')
})

test('update status rejects missing status', async () => {
  const service = stubAdminTicketService()
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.updateStatus(adminReq({ params: { ticketId: VALID_TICKET_ID }, body: {} }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'STATUS_REQUIRED')
})

test('update status changes ticket status', async () => {
  const service = stubAdminTicketService({
    updateTicketStatus: {
      id: 'ticket-1',
      ticketNumber: 'JHS-123456',
      status: 'resolved',
    },
  })
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.updateStatus(
    adminReq({ params: { ticketId: VALID_TICKET_ID }, body: { status: 'resolved' } }),
    res,
  )
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.status, 'resolved')
  assert.equal(service.calls[0].adminId, 'admin-1')
  assert.equal(service.calls[0].status, 'resolved')
})

test('update status returns 404 when ticket not found', async () => {
  const service = stubAdminTicketService({ updateTicketStatus: null })
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.updateStatus(
    adminReq({ params: { ticketId: VALID_TICKET_ID }, body: { status: 'resolved' } }),
    res,
  )
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'TICKET_NOT_FOUND')
})

test('assign ticket requires administrator authentication', async () => {
  const service = stubAdminTicketService()
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.assign({ params: { ticketId: VALID_TICKET_ID }, body: {} }, res)
  assert.equal(res.statusCode, 401)
})

test('assign ticket rejects invalid ticket id', async () => {
  const service = stubAdminTicketService()
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.assign(
    adminReq({ params: { ticketId: 'bad' }, body: { adminId: 'support-2' } }),
    res,
  )
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'INVALID_TICKET_ID')
})

test('assign ticket rejects missing adminId', async () => {
  const service = stubAdminTicketService()
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.assign(adminReq({ params: { ticketId: VALID_TICKET_ID }, body: {} }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'ADMIN_ID_REQUIRED')
})

test('assign ticket assigns to an administrator', async () => {
  const service = stubAdminTicketService({
    assignTicket: {
      id: 'ticket-1',
      ticketNumber: 'JHS-123456',
      status: 'pending',
      assignedTo: 'support-admin-2',
      assignedAdminName: 'Support Agent',
    },
  })
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.assign(
    adminReq({
      params: { ticketId: VALID_TICKET_ID },
      body: { adminId: 'support-admin-2', adminName: 'Support Agent' },
    }),
    res,
  )
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.assignedTo, 'support-admin-2')
  assert.equal(service.calls[0].adminId, 'support-admin-2')
  assert.equal(service.calls[0].assigningAdminId, 'admin-1')
})

test('assign ticket returns 404 when ticket not found', async () => {
  const service = stubAdminTicketService({ assignTicket: null })
  const controller = createAdminTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.assign(
    adminReq({
      params: { ticketId: VALID_TICKET_ID },
      body: { adminId: 'support-admin-2', adminName: 'Support Agent' },
    }),
    res,
  )
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'TICKET_NOT_FOUND')
})
