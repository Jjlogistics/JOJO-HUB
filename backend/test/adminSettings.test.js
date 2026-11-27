import test from 'node:test'
import assert from 'node:assert/strict'
import { createAdminSettingsController } from '../src/controllers/adminSettingsController.js'
import { AdminSettingsService } from '../src/services/adminSettingsService.js'
import {
  defaultSettings,
  validateSettingsUpdate,
  redactSettingsValue,
  toPublicSettings,
  IMMUTABLE_SAFEGUARDS,
} from '../src/models/adminSettingsModel.js'
import { hasPermission } from '../src/models/adminModel.js'

// Minimal in-memory Mongo-like database for the settings + history collections.
function createFakeDb() {
  const collections = new Map()
  function collection(name) {
    if (!collections.has(name)) {
      const docs = []
      const api = {
        docs,
        async findOne(filter) {
          return docs.find((d) => String(d._id) === String(filter._id)) || null
        },
        async insertOne(doc) {
          docs.push({ ...doc })
          return { insertedId: doc._id }
        },
        async insertMany(list) {
          for (const doc of list) docs.push({ ...doc })
          return { insertedCount: list.length }
        },
        async updateOne(filter, update) {
          const doc = docs.find((d) => String(d._id) === String(filter._id))
          if (doc) Object.assign(doc, update.$set || {})
          else if (update.$set) docs.push({ _id: filter._id, ...update.$set })
          return { matchedCount: doc ? 1 : 0 }
        },
        async countDocuments() {
          return docs.length
        },
        find(filter = {}) {
          let result = docs.filter((d) => {
            if (filter.category && d.category !== filter.category) return false
            if (filter.adminId && d.adminId !== filter.adminId) return false
            return true
          })
          const chain = {
            sort() { return chain },
            skip() { return chain },
            limit() { return chain },
            async toArray() { return result.slice() },
          }
          return chain
        },
      }
      collections.set(name, api)
    }
    return collections.get(name)
  }
  return { collection, collections }
}

function mockResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
}

function mockRequest(body = {}, admin = { id: 'admin1', email: 'a@b.c', role: 'SUPER_ADMIN' }, query = {}) {
  return { body, query, admin, ip: '127.0.0.1', get: () => 'test-agent' }
}

test('default settings preserve existing business rules and safe defaults', () => {
  const d = defaultSettings()
  assert.equal(d.currency.baseCurrency, 'NGN')
  assert.equal(d.currency.displayCurrency, 'USD')
  assert.deepEqual(d.currency.enabledCurrencies, ['USD', 'EUR', 'NGN'])
  assert.equal(d.shipping.standardShippingCharge, 5000)
  assert.equal(d.shipping.standardDeliveryEstimateUsa, '7-10 business days')
  assert.equal(d.shipping.standardDeliveryEstimateInternational, '10-15 business days')
  assert.equal(d.shipping.specialDeliveryCharge, 5000)
  assert.deepEqual(d.shipping.specialDeliveryCountries, ['USA', 'Canada'])
  assert.deepEqual(d.shipping.categoryDeliveryRestrictions.cake, ['USA', 'Canada'])
  assert.equal(d.shipping.cakeDeliveryEstimate, '2-4 days')
  assert.deepEqual(d.payments.enabledMethods, ['card', 'usdt', 'btc', 'eth', 'bank_transfer'])
  assert.equal(d.payments.bankTransferNigeriaOnly, true)
  assert.equal(d.policies.unpaidOrderExpiryHours, 48)
  assert.equal(d.platform.orderSubmissionEnabled, false)
  assert.deepEqual(d.safeguards, IMMUTABLE_SAFEGUARDS)
})

test('currency validation rejects unsupported codes and removing USD', () => {
  const base = defaultSettings()
  const bad1 = validateSettingsUpdate(base, { currency: { enabledCurrencies: ['EUR', 'NGN'] } })
  assert.equal(bad1.valid, false)
  assert.ok(bad1.errors.some((e) => e.includes('must always include USD')))

  const bad2 = validateSettingsUpdate(base, { currency: { displayCurrency: 'GBP' } })
  assert.equal(bad2.valid, false)

  const bad3 = validateSettingsUpdate(base, { currency: { enabledCurrencies: ['USD', 'XXX'] } })
  assert.equal(bad3.valid, false)

  const ok = validateSettingsUpdate(base, { currency: { displayCurrency: 'EUR' } })
  assert.equal(ok.valid, true)
  assert.equal(ok.value.currency.displayCurrency, 'EUR')
})

test('currency base currency cannot be changed from NGN', () => {
  const base = defaultSettings()
  const result = validateSettingsUpdate(base, { currency: { baseCurrency: 'USD' } })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('must remain NGN')))
})

test('shipping configuration validation rejects negative charges', () => {
  const base = defaultSettings()
  const result = validateSettingsUpdate(base, { shipping: { standardShippingCharge: -1 } })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('standardShippingCharge')))
})

test('shipping configuration accepts valid updates', () => {
  const base = defaultSettings()
  const result = validateSettingsUpdate(base, { shipping: { standardShippingCharge: 6000 } })
  assert.equal(result.valid, true)
  assert.equal(result.value.shipping.standardShippingCharge, 6000)
})

test('payment method validation rejects unknown methods', () => {
  const base = defaultSettings()
  const result = validateSettingsUpdate(base, { payments: { enabledMethods: ['card', 'paypal'] } })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('unsupported methods')))
})

test('bank transfer restriction default is preserved and configurable as boolean', () => {
  const base = defaultSettings()
  assert.equal(base.payments.bankTransferNigeriaOnly, true)
  const result = validateSettingsUpdate(base, { payments: { bankTransferNigeriaOnly: false } })
  assert.equal(result.valid, true)
  assert.equal(result.value.payments.bankTransferNigeriaOnly, false)
})

test('business policy validation rejects invalid expiry', () => {
  const base = defaultSettings()
  const result = validateSettingsUpdate(base, { policies: { unpaidOrderExpiryHours: 0 } })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('unpaidOrderExpiryHours')))
})

test('immutable safeguards cannot be overridden through settings', () => {
  const base = defaultSettings()
  const result = validateSettingsUpdate(base, {
    safeguards: { livePaymentProcessing: true },
    platform: { orderSubmissionEnabled: true, storefrontEnabled: false },
  })
  // safeguards patch is rejected outright
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('immutable')))

  // Even ignoring the rejected safeguards patch, orderSubmissionEnabled stays false.
  const base2 = defaultSettings()
  const result2 = validateSettingsUpdate(base2, { platform: { storefrontEnabled: false } })
  assert.equal(result2.valid, true)
  assert.equal(result2.value.platform.orderSubmissionEnabled, false)
  assert.deepEqual(result2.value.safeguards, IMMUTABLE_SAFEGUARDS)
})

test('redaction masks sensitive safeguard values', () => {
  const redacted = redactSettingsValue({ livePaymentProcessing: true, moneyMovement: true, general: { siteName: 'X' } })
  assert.equal(redacted.livePaymentProcessing, '[REDACTED]')
  assert.equal(redacted.moneyMovement, '[REDACTED]')
  assert.equal(redacted.general.siteName, 'X')
})

test('toPublicSettings re-asserts immutable safeguards on a tampered document', () => {
  const tampered = defaultSettings()
  tampered.safeguards.livePaymentProcessing = true
  tampered.platform.orderSubmissionEnabled = true
  const pub = toPublicSettings(tampered)
  assert.deepEqual(pub.safeguards, IMMUTABLE_SAFEGUARDS)
  assert.equal(pub.platform.orderSubmissionEnabled, false)
})

test('service persists validated changes and appends history', async () => {
  const db = createFakeDb()
  const logs = []
  const activityLogService = { log: async (entry) => { logs.push(entry) } }
  const service = new AdminSettingsService(db, { activityLogService })

  const updated = await service.update(
    { general: { siteName: 'JOJO HUB Store' } },
    { adminId: 'admin1', adminEmail: 'a@b.c', ipAddress: '127.0.0.1', userAgent: 'agent' },
  )
  assert.equal(updated.general.siteName, 'JOJO HUB Store')

  const history = await service.listHistory({ category: 'general' })
  assert.equal(history.items.length, 1)
  assert.equal(history.items[0].settingName, 'siteName')
  assert.equal(history.items[0].previousValue, 'JOJO HUB')
  assert.equal(history.items[0].newValue, 'JOJO HUB Store')
  assert.equal(history.items[0].adminId, 'admin1')

  // Append-only: a second change adds a new record, never overwrites.
  await service.update({ general: { siteName: 'JOJO HUB Global' } }, { adminId: 'admin2', adminEmail: 'x@y.z' })
  const history2 = await service.listHistory({ category: 'general' })
  assert.equal(history2.items.length, 2)
  assert.equal(logs.length, 2)
  assert.equal(logs[0].action, 'settings.update')
})

test('service rejects invalid updates without persisting', async () => {
  const db = createFakeDb()
  const service = new AdminSettingsService(db, {})
  await assert.rejects(
    () => service.update({ currency: { displayCurrency: 'GBP' } }, {}),
    (err) => err.code === 'SETTINGS_VALIDATION_ERROR',
  )
  const history = await service.listHistory({})
  assert.equal(history.items.length, 0)
})

test('controller get returns settings with id', async () => {
  const db = createFakeDb()
  const controller = createAdminSettingsController({ db })
  const res = mockResponse()
  await controller.get(mockRequest(), res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.id, 'global')
  assert.equal(res.body.data.currency.baseCurrency, 'NGN')
})

test('controller update persists and returns updated settings', async () => {
  const db = createFakeDb()
  const controller = createAdminSettingsController({ db })
  const res = mockResponse()
  await controller.update(mockRequest({ general: { siteName: 'New Name' } }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.general.siteName, 'New Name')
})

test('controller update returns 400 on validation error', async () => {
  const db = createFakeDb()
  const controller = createAdminSettingsController({ db })
  const res = mockResponse()
  await controller.update(mockRequest({ shipping: { standardShippingCharge: -5 } }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'SETTINGS_VALIDATION_ERROR')
})

test('controller blocks sensitive changes for non-super-admin (RBAC)', async () => {
  const db = createFakeDb()
  const controller = createAdminSettingsController({ db })
  const res = mockResponse()
  await controller.update(
    mockRequest({ platform: { storefrontEnabled: false } }, { id: 'admin2', email: 'b@c.d', role: 'ADMIN' }),
    res,
  )
  assert.equal(res.statusCode, 403)
  assert.equal(res.body.error.code, 'INSUFFICIENT_PERMISSIONS')
})

test('controller allows sensitive changes for super-admin', async () => {
  const db = createFakeDb()
  const controller = createAdminSettingsController({ db })
  const res = mockResponse()
  await controller.update(
    mockRequest({ platform: { storefrontEnabled: false } }, { id: 'admin1', email: 'a@b.c', role: 'SUPER_ADMIN' }),
    res,
  )
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.platform.storefrontEnabled, false)
})

test('controller history returns append-only entries', async () => {
  const db = createFakeDb()
  const controller = createAdminSettingsController({ db })
  await controller.update(mockRequest({ general: { lowStockThreshold: 20 } }), mockResponse())
  const res = mockResponse()
  await controller.history(mockRequest({}, { id: 'a', email: 'a@b.c', role: 'SUPER_ADMIN' }, { category: 'general' }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.length, 1)
  assert.equal(res.body.data[0].settingName, 'lowStockThreshold')
})

test('historical order amounts are not touched by settings updates', async () => {
  const db = createFakeDb()
  const service = new AdminSettingsService(db, {})
  // Seed an order with a stored amount.
  const orders = db.collection('orders')
  await orders.insertOne({ _id: 'order1', totalAmount: 12345, currency: 'NGN' })
  await service.update({ currency: { displayCurrency: 'EUR' } }, {})
  const order = await orders.findOne({ _id: 'order1' })
  assert.equal(order.totalAmount, 12345)
  assert.equal(order.currency, 'NGN')
})

test('RBAC: settings:write is limited to SUPER_ADMIN and ADMIN', () => {
  assert.equal(hasPermission('SUPER_ADMIN', 'settings:write'), true)
  assert.equal(hasPermission('ADMIN', 'settings:write'), true)
  assert.equal(hasPermission('ANALYST', 'settings:write'), false)
  assert.equal(hasPermission('ORDER_MANAGER', 'settings:write'), false)
  assert.equal(hasPermission('PRODUCT_MANAGER', 'settings:write'), false)
  assert.equal(hasPermission('CUSTOMER_SUPPORT', 'settings:write'), false)
  assert.equal(hasPermission('ANALYST', 'settings:read'), true)
})