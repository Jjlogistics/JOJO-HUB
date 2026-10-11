import { describe, expect, it } from 'vitest'
import {
  catalogConfig,
  getCatalogAvailability,
  getCatalogNotice,
  getCatalogPrice,
  selectCatalog,
} from './catalogConfig'
import { developmentProducts } from './developmentProducts'
import { verifiedProducts } from './verifiedProducts'

describe('catalog status and pricing', () => {
  it('keeps development sample prices separate from verified records', () => {
    const sampleProduct = developmentProducts[0]

    expect(sampleProduct.samplePrice).toEqual({ amount: 49.99, currency: 'USD' })
    expect(sampleProduct.pricing).toMatchObject({
      baseCurrency: 'NGN',
      basePriceNgn: null,
      status: 'unverified',
      lastConfirmedAt: null,
    })
    expect(sampleProduct).not.toHaveProperty('price')
    expect(sampleProduct).not.toHaveProperty('currency')
    expect(verifiedProducts).not.toBe(developmentProducts)
  })

  it('allows browsing in development while never enabling real orders or payments', () => {
    expect(catalogConfig.allowsOrderSubmission).toBe(false)
    expect(catalogConfig.allowsPayment).toBe(false)
    expect(getCatalogNotice('development')).toMatch(/sample data/i)
    expect(getCatalogNotice('development')).toMatch(/cannot place an order or take payment/i)
    expect(getCatalogNotice('production', 0)).toMatch(/no verified catalog/i)
  })

  it('uses sample prices only in development mode', () => {
    const sampleProduct = developmentProducts[0]

    expect(getCatalogPrice(sampleProduct, {}, 'development')).toEqual({
      amount: 49.99,
      currency: 'USD',
      isSample: true,
    })
    expect(getCatalogPrice(sampleProduct, {}, 'production')).toBeNull()
  })

  it('never falls back to development records in production mode', () => {
    const development = [{ id: 'sample', samplePrice: { amount: 12, currency: 'USD' } }]
    const unverified = [{ id: 'unverified', samplePrice: { amount: 12, currency: 'USD' } }]
    const verified = [{
      id: 'verified',
      status: 'published',
      pricing: {
        baseCurrency: 'NGN',
        basePriceNgn: 12000,
        status: 'verified',
        lastConfirmedAt: '2026-10-01T00:00:00.000Z',
      },
      inventory: {
        status: 'in-stock',
        source: 'verified-stock-check',
        lastCheckedAt: '2026-10-01T00:00:00.000Z',
      },
    }]
    const draft = { ...verified[0], id: 'draft', status: 'draft' }
    const missingAvailability = { ...verified[0], id: 'unknown-inventory', inventory: { status: 'unverified' } }

    expect(selectCatalog('production', development, [...unverified, ...verified, draft, missingAvailability])).toEqual(verified)
    expect(selectCatalog('development', development, verified)).toBe(development)
  })

  it('requires verified NGN pricing and a confirmation timestamp in production', () => {
    const product = {
      pricing: {
        baseCurrency: 'NGN',
        basePriceNgn: 25000,
        status: 'verified',
        lastConfirmedAt: '2026-10-01T00:00:00.000Z',
        variantPricesNgn: {},
      },
    }

    expect(getCatalogPrice(product, {}, 'production')).toEqual({
      amount: 25000,
      currency: 'NGN',
      isSample: false,
    })
    expect(
      getCatalogPrice({ ...product, pricing: { ...product.pricing, baseCurrency: 'USD' } }, {}, 'production'),
    ).toBeNull()
    expect(
      getCatalogPrice({ ...product, pricing: { ...product.pricing, lastConfirmedAt: null } }, {}, 'production'),
    ).toBeNull()
  })

  it('resolves explicit variant-specific NGN prices without guessing', () => {
    const product = {
      pricing: {
        baseCurrency: 'NGN',
        basePriceNgn: 30000,
        status: 'verified',
        lastConfirmedAt: '2026-10-01T00:00:00.000Z',
        variantPricesNgn: { 'Size=large': 36000 },
      },
      variants: [
        {
          name: 'Size',
          options: [
            { id: 'small', label: 'Small' },
            { id: 'large', label: 'Large' },
          ],
        },
      ],
    }

    expect(
      getCatalogPrice(product, { Size: 'large' }, 'production'),
    ).toEqual({ amount: 36000, currency: 'NGN', isSample: false })
    expect(
      getCatalogPrice(product, { Size: 'small' }, 'production'),
    ).toEqual({ amount: 30000, currency: 'NGN', isSample: false })
  })

  it('only exposes inventory status with a source and confirmation timestamp', () => {
    const verified = {
      inventory: {
        status: 'in-stock',
        source: 'supplier-feed',
        lastCheckedAt: '2026-10-01T00:00:00.000Z',
      },
    }
    expect(getCatalogAvailability(verified, 'production')).toEqual({
      status: 'in-stock',
      lastCheckedAt: '2026-10-01T00:00:00.000Z',
    })
    expect(
      getCatalogAvailability({ inventory: { status: 'in-stock' } }, 'production'),
    ).toBeNull()
    expect(getCatalogAvailability(verified, 'development')).toBeNull()
  })
})
