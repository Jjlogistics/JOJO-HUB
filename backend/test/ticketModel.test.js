import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as model from '../src/models/ticketModel.js'

test('ticket model validates a complete ticket', () => {
  const result = model.validateTicket({
    customerId: 'firebase-uid-1',
    customerEmail: 'customer@example.com',
    customerName: 'Test Customer',
    category: 'billing',
    subject: 'Overcharged on invoice',
    description: 'I was charged twice for the same order.',
    priority: 'high',
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.status, 'open')
  assert.equal(result.value.priority, 'high')
  assert.equal(result.value.assignedTo, null)
  assert.equal(result.value.messages.length, 0)
  assert.ok(result.value.createdAt)
  assert.ok(result.value.updatedAt)
})

test('ticket model defaults status to open and priority to medium', () => {
  const result = model.validateTicket({
    customerId: 'uid-1',
    customerEmail: 'customer@example.com',
    category: 'general',
    subject: 'Subject',
    description: 'Description',
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.status, 'open')
  assert.equal(result.value.priority, 'medium')
})

test('ticket model rejects missing required fields', () => {
  const result = model.validateTicket({})
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('customerId')))
  assert.ok(result.errors.some((e) => e.includes('customerEmail')))
  assert.ok(result.errors.some((e) => e.includes('category')))
  assert.ok(result.errors.some((e) => e.includes('subject')))
  assert.ok(result.errors.some((e) => e.includes('description')))
})

test('ticket model rejects invalid category', () => {
  const result = model.validateTicket({
    customerId: 'uid-1',
    customerEmail: 'customer@example.com',
    category: 'not-a-category',
    subject: 'Subject',
    description: 'Description',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('category')))
})

test('ticket model rejects subject and description exceeding max length', () => {
  const result = model.validateTicket({
    customerId: 'uid-1',
    customerEmail: 'customer@example.com',
    category: 'general',
    subject: 'A'.repeat(201),
    description: 'B'.repeat(5001),
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('subject')))
  assert.ok(result.errors.some((e) => e.includes('description')))
})

test('ticket model rejects invalid priority', () => {
  const result = model.validateTicket({
    customerId: 'uid-1',
    customerEmail: 'customer@example.com',
    category: 'general',
    subject: 'Subject',
    description: 'Description',
    priority: 'critical',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('priority')))
})

test('ticket status update validation accepts valid statuses', () => {
  for (const status of ['open', 'pending', 'resolved', 'closed']) {
    const result = model.validateTicketUpdate({ status })
    assert.equal(result.valid, true, `status ${status} should be valid`)
  }
})

test('ticket status update validation rejects invalid status', () => {
  const result = model.validateTicketUpdate({ status: 'archived' })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('status')))
})

test('message validation accepts valid customer message', () => {
  const result = model.validateMessage({
    senderType: 'customer',
    senderId: 'uid-1',
    senderName: 'Customer',
    message: 'Hello support.',
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.isInternal, false)
})

test('message validation accepts internal admin message', () => {
  const result = model.validateMessage({
    senderType: 'admin',
    senderId: 'admin-1',
    senderName: 'Admin',
    message: 'Internal note.',
    isInternal: true,
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.isInternal, true)
})

test('message validation rejects invalid senderType', () => {
  const result = model.validateMessage({
    senderType: 'system',
    senderId: 'uid-1',
    senderName: 'System',
    message: 'Hello',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('senderType')))
})

test('sanitize adds id and ticketNumber', () => {
  const ticket = { _id: 'abc123def456abc123def456', subject: 'Test' }
  const sanitized = model.sanitize(ticket)
  assert.equal(sanitized.id, 'abc123def456abc123def456')
  assert.equal(sanitized.ticketNumber, '23DEF456')
})

test('sanitize returns null for null input', () => {
  assert.equal(model.sanitize(null), null)
})

test('ticket statuses and categories are exported constants', () => {
  assert.deepEqual(model.TICKET_STATUSES, ['open', 'pending', 'resolved', 'closed'])
  assert.ok(Array.isArray(model.TICKET_CATEGORIES))
  assert.ok(model.TICKET_CATEGORIES.includes('billing'))
  assert.ok(model.TICKET_CATEGORIES.includes('technical'))
})
