import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as userModel from '../src/models/userModel.js'
import * as productModel from '../src/models/productModel.js'
import * as orderModel from '../src/models/orderModel.js'

test('user model rejects invalid email', () => {
  const result = userModel.validate({ email: 'bad' })
  assert.equal(result.valid, false)
})

test('product model rejects negative price', () => {
  const result = productModel.validate({ name: 'P', price: -1 })
  assert.equal(result.valid, false)
})

test('product model rejects invalid status', () => {
  const result = productModel.validate({ name: 'P', price: 1, status: 'foo' })
  assert.equal(result.valid, false)
})

test('order model rejects invalid payment status', () => {
  const result = orderModel.validate({ customerId: 'u1', paymentStatus: 'foo' })
  assert.equal(result.valid, false)
})

test('order model rejects negative total', () => {
  const result = orderModel.validate({ customerId: 'u1', totalAmount: -5 })
  assert.equal(result.valid, false)
})
