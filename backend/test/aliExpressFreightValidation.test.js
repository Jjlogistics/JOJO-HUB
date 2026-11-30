import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AliExpressService } from '../src/services/aliExpressService.js'

const ADMIN = { adminId: 'admin-1', adminEmail: 'admin@example.com' }

function makeService() {
  const repository = {
    async findByProvider() { return null },
    async findConnected() { return null },
    async createIntegration() { return null },
    async updateIntegration() { return null },
    async disconnect() { return { matchedCount: 1 } },
    collection: { findOne: async () => null },
  }
  const oauthService = { getDecryptedAccessToken: async () => null }
  const db = { collection: () => repository.collection }
  return new AliExpressService({ repository, oauthService, db })
}

test('freight validation accepts valid destination data', async () => {
  const svc = makeService()
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: 2, destinationCountry: 'US', province: 'California', provinceCode: 'CA', cityCode: 'LAX', skuId: 'sku-1', currency: 'USD' }),
    (error) => error.code === 'ALIEXPRESS_NOT_AUTHORIZED'
  )
})

test('freight validation rejects missing product ID', async () => {
  const svc = makeService()
  await assert.rejects(
    svc.queryFreight({ quantity: 2, destinationCountry: 'US' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR' && error.errors.some((e) => e.includes('productId'))
  )
})

test('freight validation rejects invalid quantity', async () => {
  const svc = makeService()
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: 0, destinationCountry: 'US' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR' && error.errors.some((e) => e.includes('quantity'))
  )
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: 2.5, destinationCountry: 'US' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR'
  )
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: -1, destinationCountry: 'US' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR'
  )
})

test('freight validation rejects invalid destination country', async () => {
  const svc = makeService()
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: 2, destinationCountry: 'usa' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR' && error.errors.some((e) => e.includes('destinationCountry'))
  )
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: 2, destinationCountry: 'USA' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR' && error.errors.some((e) => e.includes('destinationCountry'))
  )
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: 2, destinationCountry: 'US ' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR'
  )
})

test('freight validation rejects invalid currency', async () => {
  const svc = makeService()
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: 2, destinationCountry: 'US', currency: 'usd' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR' && error.errors.some((e) => e.includes('currency'))
  )
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: 2, destinationCountry: 'US', currency: 'US' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR' && error.errors.some((e) => e.includes('currency'))
  )
})

test('freight validation rejects empty province, province code and city code', async () => {
  const svc = makeService()
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: 2, destinationCountry: 'US', province: '  ' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR' && error.errors.some((e) => e.includes('province'))
  )
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: 2, destinationCountry: 'US', provinceCode: '' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR' && error.errors.some((e) => e.includes('provinceCode'))
  )
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: 2, destinationCountry: 'US', cityCode: '\t' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR' && error.errors.some((e) => e.includes('cityCode'))
  )
})

test('freight validation rejects malformed SKU identifier', async () => {
  const svc = makeService()
  await assert.rejects(
    svc.queryFreight({ productId: 'prod-1', quantity: 2, destinationCountry: 'US', skuId: 'bad sku!' }),
    (error) => error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR' && error.errors.some((e) => e.includes('skuId'))
  )
})
