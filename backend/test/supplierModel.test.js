import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as model from '../src/models/supplierModel.js'

test('supplier model validates a complete supplier', () => {
  const result = model.validateSupplier({
    businessName: 'Acme Goods Co.',
    description: 'A reliable supplier of general merchandise.',
    contactName: 'Jane Doe',
    contactEmail: 'jane@acmegoods.example.com',
    contactPhone: '+1-555-0100',
    website: 'https://acmegoods.example.com',
    address: '123 Industrial Ave',
    country: 'US',
    city: 'Chicago',
    categories: ['general', 'billing'],
    productTypes: ['electronics', 'home goods'],
    notes: 'Preferred vendor for Q1.',
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.status, 'active')
  assert.equal(result.value.verificationStatus, 'pending')
  assert.equal(result.value.verifiedAt, null)
  assert.equal(result.value.verifiedBy, null)
  assert.equal(result.value.categories.length, 2)
  assert.equal(result.value.productTypes.length, 2)
})

test('supplier model defaults status to active and verification to pending', () => {
  const result = model.validateSupplier({ businessName: 'Test Supplier' })
  assert.equal(result.valid, true)
  assert.equal(result.value.status, 'active')
  assert.equal(result.value.verificationStatus, 'pending')
})

test('supplier model rejects missing business name', () => {
  const result = model.validateSupplier({})
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('businessName')))
})

test('supplier model rejects invalid verification status', () => {
  const result = model.validateSupplier({
    businessName: 'Test Supplier',
    verificationStatus: 'invalid-status',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('verification status')))
})

test('supplier model rejects invalid status', () => {
  const result = model.validateSupplier({
    businessName: 'Test Supplier',
    status: 'archived',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('status')))
})

test('supplier model rejects invalid contact email', () => {
  const result = model.validateSupplier({
    businessName: 'Test Supplier',
    contactEmail: 'not-an-email',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('contact email')))
})

test('supplier model rejects business name exceeding max length', () => {
  const result = model.validateSupplier({
    businessName: 'A'.repeat(201),
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('business name')))
})

test('supplier model rejects non-array categories', () => {
  const result = model.validateSupplier({
    businessName: 'Test Supplier',
    categories: 'not-an-array',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('categories')))
})

test('supplier model sanitize adds id field', () => {
  const supplier = { _id: '000000000000000000000001', businessName: 'Test' }
  const sanitized = model.sanitize(supplier)
  assert.equal(sanitized.id, '000000000000000000000001')
  assert.equal(sanitized.businessName, 'Test')
})

test('supplier model sanitize returns null for null input', () => {
  assert.equal(model.sanitize(null), null)
})

test('verify supplier decision validates pending/approved/rejected', () => {
  assert.equal(model.validateVerificationDecision({ verificationStatus: 'approved' }).valid, true)
  assert.equal(model.validateVerificationDecision({ verificationStatus: 'rejected' }).valid, true)
  assert.equal(model.validateVerificationDecision({ verificationStatus: 'pending' }).valid, true)
  assert.equal(model.validateVerificationDecision({ verificationStatus: 'archived' }).valid, false)
})
