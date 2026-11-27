import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as model from '../src/models/inventoryAdjustmentModel.js'
import { InventoryAdjustmentRepository } from '../src/repositories/inventoryAdjustmentRepository.js'

function makeCollection(documents = []) {
  return {
    async insertOne(doc) {
      documents.push(doc)
      return { insertedId: doc._id || documents.length }
    },
    find(filter, options = {}) {
      let items = [...documents]
      if (filter && filter.productId) items = items.filter((d) => d.productId === filter.productId)
      if (options.sort) {
        const [[key, dir]] = Object.entries(options.sort)
        items.sort((a, b) => {
          const av = new Date(a[key] || 0)
          const bv = new Date(b[key] || 0)
          return dir === -1 ? (bv - av) : (av - bv)
        })
      }
      if (options.limit !== undefined) items = items.slice(0, options.limit)
      return { toArray: async () => items }
    },
    async createIndex() { return 'index' },
  }
}

function makeDb() {
  const documents = []
  return {
    collection() {
      return makeCollection(documents)
    },
  }
}

test('inventory adjustment model validates required fields', () => {
  const invalid = model.validate({})
  assert.equal(invalid.valid, false)
  assert.ok(invalid.errors.some((e) => e.includes('productId')))
  assert.ok(invalid.errors.some((e) => e.includes('newQuantity')))
  assert.ok(invalid.errors.some((e) => e.includes('quantityChanged')))
  assert.ok(invalid.errors.some((e) => e.includes('reason')))
  assert.ok(invalid.errors.some((e) => e.includes('adminId')))
})

test('inventory adjustment model rejects negative quantity', () => {
  const result = model.validate({
    productId: 'p1', previousQuantity: 0, newQuantity: -1, quantityChanged: -1,
    reason: 'test', adminId: 'a1',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('newQuantity')))
})

test('inventory adjustment model rejects mismatched quantityChanged', () => {
  const result = model.validate({
    productId: 'p1', previousQuantity: 5, newQuantity: 10, quantityChanged: 99,
    reason: 'test', adminId: 'a1',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('quantityChanged')))
})

test('inventory adjustment model accepts valid entry', () => {
  const result = model.validate({
    productId: 'p1', previousQuantity: 5, newQuantity: 10, quantityChanged: 5,
    reason: 'Restock', adminId: 'a1',
  })
  assert.equal(result.valid, true)
  assert.ok(result.value.createdAt instanceof Date)
  assert.ok(result.value.updatedAt instanceof Date)
})

test('inventory adjustment model indexes are defined', () => {
  assert.ok(Array.isArray(model.indexes) && model.indexes.length > 0)
  assert.ok(model.indexes.some((i) => i.key.productId === 1))
})

test('inventory adjustment repository validates before insert', async () => {
  const repo = new InventoryAdjustmentRepository(makeDb())
  await assert.rejects(
    () => repo.logAdjustment({}),
    (err) => err.message.includes('productId is required')
  )
})

test('inventory adjustment repository inserts valid entry', async () => {
  const repo = new InventoryAdjustmentRepository(makeDb())
  const entry = await repo.logAdjustment({
    productId: 'p1', previousQuantity: 5, newQuantity: 10, quantityChanged: 5,
    reason: 'Restock', adminId: 'a1',
  })
  assert.ok(entry._id)
  assert.equal(entry.productId, 'p1')
  assert.equal(entry.quantityChanged, 5)
  assert.equal(entry.reason, 'Restock')
})

test('inventory adjustment repository listForProduct returns entries sorted desc', async () => {
  const repo = new InventoryAdjustmentRepository(makeDb())
  await repo.logAdjustment({ productId: 'p1', previousQuantity: 0, newQuantity: 5, quantityChanged: 5, reason: 'a', adminId: 'a1' })
  await new Promise((r) => setTimeout(r, 10))
  await repo.logAdjustment({ productId: 'p1', previousQuantity: 5, newQuantity: 10, quantityChanged: 5, reason: 'b', adminId: 'a1' })
  const list = await repo.listForProduct('p1')
  assert.equal(list.length, 2)
  assert.equal(list[0].reason, 'b')
  assert.equal(list[1].reason, 'a')
})
