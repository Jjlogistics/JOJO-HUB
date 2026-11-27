import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AdminAnalyticsService } from '../src/services/adminAnalyticsService.js'

function resolveDocValue(doc, path) {
  if (typeof path === 'string' && path.startsWith('$')) {
    const field = path.slice(1)
    const parts = field.split('.')
    let val = doc
    for (const p of parts) {
      if (val === null || val === undefined || typeof val !== 'object') return undefined
      val = val[p]
    }
    return val
  }
  return doc[path]
}

function makeCollection(documents = []) {
  return {
    aggregate(pipeline) {
      let items = [...documents]
      for (const stage of pipeline) {
        if (stage.$match) {
          const { $match: filter } = stage
          items = items.filter((doc) => {
            for (const [key, value] of Object.entries(filter)) {
              if (key === 'createdAt') {
                const docDate = new Date(doc.createdAt)
                if (value.$gte && docDate < new Date(value.$gte)) return false
                if (value.$lte && docDate > new Date(value.$lte)) return false
              } else {
                const docVal = resolveDocValue(doc, key)
                if (docVal !== value) return false
              }
            }
            return true
          })
        } else if (stage.$group) {
          const { $group: group } = stage
          const groups = new Map()
          for (const doc of items) {
            let key
            if (group._id === null) key = 'null'
            else if (typeof group._id === 'object' && group._id !== null && group._id.$ifNull) {
              const [field, def] = group._id.$ifNull
              key = resolveDocValue(doc, field) || def
            } else {
              key = resolveDocValue(doc, group._id)
            }
            if (!groups.has(key)) groups.set(key, { _id: key })
            const g = groups.get(key)
            if (group.total) g.total = (g.total || 0) + 1
            if (group.published) g.published = (g.published || 0) + (doc.status === 'published' ? 1 : 0)
            if (group.archived) g.archived = (g.archived || 0) + (doc.status === 'archived' ? 1 : 0)
            if (group.draft) g.draft = (g.draft || 0) + (doc.status === 'draft' ? 1 : 0)
            if (group.revenueKobo) {
              if (doc.paymentStatus === 'paid') g.revenueKobo = (g.revenueKobo || 0) + (doc.totalAmount || 0)
            }
            if (group.byStatus) {
              g.byStatus = g.byStatus || []
              g.byStatus.push({ status: doc.status, paymentStatus: doc.paymentStatus, totalAmount: doc.totalAmount || 0 })
            }
            if (group.count) g.count = (g.count || 0) + 1
            if (group.quantity) {
              const qtyExpr = group.quantity
              let qtyValue
              if (typeof qtyExpr === 'object' && qtyExpr.$sum && typeof qtyExpr.$sum === 'string') {
                qtyValue = resolveDocValue(doc, qtyExpr.$sum) || 0
              } else {
                qtyValue = resolveDocValue(doc, 'quantity') || 0
              }
              g.quantity = (g.quantity || 0) + qtyValue
            }
            if (group.orders) g.orders = (g.orders || 0) + 1
            if (group.revenueKobo_items) {
              g.revenueKobo_items = (g.revenueKobo_items || 0) + ((resolveDocValue(doc, 'unitPriceKobo') || 0) * (resolveDocValue(doc, 'quantity') || 0))
            }
            if (group.name === undefined) g.name = resolveDocValue(doc, 'name')
          }
          items = Array.from(groups.values())
        } else if (stage.$unwind) {
          const path = stage.$unwind.path.replace('$', '')
          const expanded = []
          for (const doc of items) {
            const arr = resolveDocValue(doc, path) || []
            for (const item of arr) expanded.push({ ...doc, [path]: item })
          }
          items = expanded
        } else if (stage.$sort) {
          const [sortKey] = Object.entries(stage.$sort)
          const dir = sortKey[1]
          items.sort((a, b) => {
            const av = resolveDocValue(a, sortKey[0])
            const bv = resolveDocValue(b, sortKey[0])
            return (av < bv ? -1 : av > bv ? 1 : 0) * dir
          })
        } else if (stage.$limit) {
          items = items.slice(0, stage.$limit)
        }
      }
      return { toArray: async () => items }
    },
    find(filter) {
      let items = [...documents]
      if (filter) {
        for (const [key, value] of Object.entries(filter)) {
          if (key === '$expr') {
            items = items.filter((d) => {
              const lhs = resolveDocValue(d, value.$lte[0])
              const rhs = value.$lte[1]
              return lhs !== undefined && lhs <= rhs
            })
          } else if (key === 'inventory.trackingMode') {
            items = items.filter((d) => d.inventory && d.inventory.trackingMode === value)
          } else if (value && value.$expr) {
            items = items.filter((d) => {
              const lhs = resolveDocValue(d, '$inventory.quantity')
              const rhs = value.$expr.$lte[1]
              return lhs !== undefined && lhs <= rhs
            })
          }
        }
      }
      const chain = {
        sort(sortKey) {
          const [key] = Object.entries(sortKey)
          const dir = sortKey[key] === -1 ? -1 : 1
          items.sort((a, b) => {
            const av = resolveDocValue(a, key)
            const bv = resolveDocValue(b, key)
            return (av < bv ? -1 : av > bv ? 1 : 0) * dir
          })
          return chain
        },
        limit(n) {
          items = items.slice(0, n)
          return chain
        },
        async toArray() {
          return items
        },
      }
      return chain
    },
    async insertMany(docs) {
      documents.push(...docs)
    },
    async insertOne(doc) {
      documents.push(doc)
      return { insertedId: doc._id || documents.length }
    },
    async countDocuments() {
      return documents.length
    },
  }
}

function makeDb(documents = {}) {
  const collections = {}
  for (const [name, docs] of Object.entries(documents)) {
    collections[name] = makeCollection(docs)
  }
  return {
    collection(name) {
      if (!collections[name]) collections[name] = makeCollection()
      return collections[name]
    },
  }
}

test('analytics summary returns zeroed counts on empty db', async () => {
  const service = new AdminAnalyticsService(makeDb())
  const summary = await service.summary()
  assert.equal(summary.products.total, 0)
  assert.equal(summary.products.active, 0)
  assert.equal(summary.customers.total, 0)
  assert.equal(summary.orders.total, 0)
  assert.equal(summary.orders.revenueKobo, 0)
  assert.equal(summary.orders.revenueCurrency, 'NGN')
})

test('analytics summary counts products, customers, orders by status', async () => {
  const db = makeDb({
    products: [
      { name: 'A', status: 'published', category: 'shoes', createdAt: new Date('2026-01-01') },
      { name: 'B', status: 'draft', category: 'shoes', createdAt: new Date('2026-01-02') },
      { name: 'C', status: 'archived', category: 'bags', createdAt: new Date('2026-01-03') },
    ],
    users: [
      { email: 'a@example.com', createdAt: new Date('2026-01-01') },
      { email: 'b@example.com', createdAt: new Date('2026-01-02') },
    ],
    orders: [
      { status: 'paid', paymentStatus: 'paid', totalAmount: 10000, createdAt: new Date('2026-01-01') },
      { status: 'cancelled', paymentStatus: 'paid', totalAmount: 5000, createdAt: new Date('2026-01-02') },
    ],
  })
  const service = new AdminAnalyticsService(db)
  const summary = await service.summary()
  assert.equal(summary.products.total, 3)
  assert.equal(summary.products.active, 1)
  assert.equal(summary.products.draft, 1)
  assert.equal(summary.products.archived, 1)
  assert.equal(summary.customers.total, 2)
  assert.equal(summary.orders.total, 2)
    assert.equal(summary.orders.byStatus.paid, 1)
    assert.equal(summary.orders.byStatus.cancelled, 1)
    assert.equal(summary.orders.revenueKobo, 15000)
})

test('analytics summary respects date range filter', async () => {
  const db = makeDb({
    orders: [
      { status: 'paid', paymentStatus: 'paid', totalAmount: 10000, createdAt: new Date('2026-01-01') },
      { status: 'paid', paymentStatus: 'paid', totalAmount: 20000, createdAt: new Date('2026-02-01') },
    ],
  })
  const service = new AdminAnalyticsService(db)
  const summary = await service.summary({ from: '2026-01-15', to: '2026-01-31' })
  assert.equal(summary.orders.total, 0)
  assert.equal(summary.orders.revenueKobo, 0)
  assert.equal(summary.period.from, '2026-01-15')
  assert.equal(summary.period.to, '2026-01-31')
})

test('analytics ordersOverTime returns empty on empty db', async () => {
  const service = new AdminAnalyticsService(makeDb())
  const result = await service.ordersOverTime()
  assert.deepEqual(result, [])
})

test('analytics categoryDistribution groups by category', async () => {
  const db = makeDb({
    products: [
      { name: 'A', status: 'published', category: 'shoes' },
      { name: 'B', status: 'draft', category: 'shoes' },
      { name: 'C', status: 'published', category: 'bags' },
    ],
  })
  const service = new AdminAnalyticsService(db)
  const result = await service.categoryDistribution()
  const shoes = result.find((r) => r._id === 'shoes')
  const bags = result.find((r) => r._id === 'bags')
  assert.equal(shoes.count, 2)
  assert.equal(shoes.published, 1)
  assert.equal(bags.count, 1)
  assert.equal(bags.published, 1)
})

test('analytics topSellingProducts only includes paid orders', async () => {
  const db = makeDb({
    orders: [
      {
        status: 'paid', paymentStatus: 'paid', createdAt: new Date('2026-01-01'),
        items: [{ productId: 'p1', name: 'Widget', quantity: 3, unitPriceKobo: 1000 }],
      },
      {
        status: 'cancelled', paymentStatus: 'unpaid', createdAt: new Date('2026-01-02'),
        items: [{ productId: 'p2', name: 'Gadget', quantity: 10, unitPriceKobo: 500 }],
      },
    ],
  })
  const service = new AdminAnalyticsService(db)
  const result = await service.topSellingProducts()
  assert.ok(Array.isArray(result))
  assert.ok(result.length >= 1)
  const widget = result.find((r) => r._id === 'p1')
  assert.ok(widget, 'paid order product should appear')
  assert.equal(widget.quantity, 3)
  const gadget = result.find((r) => r._id === 'p2')
  assert.ok(!gadget, 'unpaid order product should not appear')
})

test('analytics lowStockProducts returns empty on empty db', async () => {
  const service = new AdminAnalyticsService(makeDb())
  const result = await service.lowStockProducts()
  assert.deepEqual(result, [])
})

test('analytics lowStockProducts filters tracked inventory only', async () => {
  const db = makeDb({
    products: [
      { name: 'Tracked Low', status: 'published', inventory: { trackingMode: 'tracked', quantity: 1, lowStockThreshold: 5 } },
      { name: 'Tracked Ok', status: 'published', inventory: { trackingMode: 'tracked', quantity: 10, lowStockThreshold: 5 } },
      { name: 'Untracked Low', status: 'published', inventory: { trackingMode: 'untracked', quantity: 0 } },
    ],
  })
  const service = new AdminAnalyticsService(db)
  const result = await service.lowStockProducts({ threshold: 5 })
  assert.equal(result.length, 1)
  assert.equal(result[0].name, 'Tracked Low')
})
