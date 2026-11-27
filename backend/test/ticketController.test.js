import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createTicketController } from '../src/controllers/ticketController.js'

function mockResponse() {
  return {
    statusCode: 200,
    status: function (code) { this.statusCode = code; return this },
    json: function (body) { this.body = body; return this },
  }
}

function stubTicketService(overrides = {}) {
  const calls = []
  return {
    calls,
    createTicket: async (input) => {
      calls.push({ method: 'createTicket', input })
      return overrides.createTicket ?? {
        id: 'ticket-1',
        ticketNumber: 'JHS-123456',
        customerId: input.customerId,
        status: 'open',
        subject: input.subject,
      }
    },
    listCustomerTickets: async (customerId, opts) => {
      calls.push({ method: 'listCustomerTickets', customerId, opts })
      return overrides.listCustomerTickets ?? {
        data: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
      }
    },
    getCustomerTicket: async (ticketId, customerId) => {
      calls.push({ method: 'getCustomerTicket', ticketId, customerId })
      return overrides.getCustomerTicket ?? null
    },
    addCustomerMessage: async (ticketId, customerId, input) => {
      calls.push({ method: 'addCustomerMessage', ticketId, customerId, input })
      return overrides.addCustomerMessage ?? {
        _id: 'msg-1',
        senderType: 'customer',
        message: input.message,
        createdAt: new Date(),
      }
    },
  }
}

function firebaseIdentity(uid = 'firebase-uid-1', email = 'customer@example.com') {
  return { firebaseIdentity: { uid, email } }
}

const VALID_TICKET_ID = '000000000000000000000001'

test('create ticket requires firebase authentication', async () => {
  const service = stubTicketService()
  const controller = createTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.create({ query: {}, body: {} }, res)
  assert.equal(res.statusCode, 401)
  assert.equal(res.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('create ticket returns created ticket for valid input', async () => {
  const service = stubTicketService()
  const controller = createTicketController({ ticketService: service })
  const res = mockResponse()
  const body = {
    category: 'billing',
    subject: 'Overcharged',
    description: 'I was charged twice.',
    priority: 'high',
    customerName: 'Test Customer',
  }
  await controller.create(
    { ...firebaseIdentity(), query: {}, body },
    res,
  )
  assert.equal(res.statusCode, 201)
  assert.equal(res.body.data.id, 'ticket-1')
  assert.equal(service.calls[0].method, 'createTicket')
  assert.equal(service.calls[0].input.customerId, 'firebase-uid-1')
})

test('list tickets requires authentication', async () => {
  const service = stubTicketService()
  const controller = createTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.list({ query: {} }, res)
  assert.equal(res.statusCode, 401)
  assert.equal(res.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('list tickets returns customer tickets with pagination', async () => {
  const service = stubTicketService({
    listCustomerTickets: {
      data: [{ id: 'ticket-1', ticketNumber: 'JHS-123456', status: 'open' }],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    },
  })
  const controller = createTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.list(
    { ...firebaseIdentity(), query: { page: '1', limit: '20' } },
    res,
  )
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.length, 1)
  assert.equal(service.calls[0].customerId, 'firebase-uid-1')
})

test('get ticket rejects invalid ticket id', async () => {
  const service = stubTicketService()
  const controller = createTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.get(
    { ...firebaseIdentity(), params: { ticketId: 'not-an-objectid' } },
    res,
  )
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'INVALID_TICKET_ID')
})

test('get ticket returns 404 when ticket not found for customer', async () => {
  const service = stubTicketService({ getCustomerTicket: null })
  const controller = createTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.get(
    { ...firebaseIdentity(), params: { ticketId: VALID_TICKET_ID } },
    res,
  )
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'TICKET_NOT_FOUND')
})

test('get ticket returns the customer ticket and enforces ownership', async () => {
  const service = stubTicketService({
    getCustomerTicket: {
      id: 'ticket-1',
      ticketNumber: 'JHS-123456',
      status: 'open',
      subject: 'Help',
    },
  })
  const controller = createTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.get(
    { ...firebaseIdentity(), params: { ticketId: VALID_TICKET_ID } },
    res,
  )
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.id, 'ticket-1')
  assert.equal(service.calls[0].customerId, 'firebase-uid-1')
})

test('reply requires authentication', async () => {
  const service = stubTicketService()
  const controller = createTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.reply({ params: { ticketId: VALID_TICKET_ID }, body: {} }, res)
  assert.equal(res.statusCode, 401)
})

test('reply rejects invalid ticket id', async () => {
  const service = stubTicketService()
  const controller = createTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.reply(
    { ...firebaseIdentity(), params: { ticketId: 'bad' }, body: { message: 'hi' } },
    res,
  )
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'INVALID_TICKET_ID')
})

test('reply returns 404 when ticket not found for customer', async () => {
  const service = stubTicketService({ addCustomerMessage: null })
  const controller = createTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.reply(
    { ...firebaseIdentity(), params: { ticketId: VALID_TICKET_ID }, body: { message: 'hi' } },
    res,
  )
  assert.equal(res.statusCode, 404)
})

test('reply creates a customer message', async () => {
  const service = stubTicketService({
    getCustomerTicket: { id: 'ticket-1', status: 'open', subject: 'Help' },
    addCustomerMessage: { _id: 'msg-1', senderType: 'customer', message: 'hi' },
  })
  const controller = createTicketController({ ticketService: service })
  const res = mockResponse()
  await controller.reply(
    { ...firebaseIdentity(), params: { ticketId: VALID_TICKET_ID }, body: { message: 'hi' } },
    res,
  )
  assert.equal(res.statusCode, 201)
  assert.equal(res.body.data.senderType, 'customer')
  assert.equal(service.calls[0].customerId, 'firebase-uid-1')
})
