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
  const verifiedPrice = {
    status: 'verified',
    sourceRef: 'operator-reviewed-price-source',
    verificationMethod: 'admin-attestation-v1',
    verifiedBy: 'catalog-admin',
    verifiedAt: '2026-10-01T00:00:00.000Z',
  }
  const verifiedAvailability = {
    status: 'verified',
    sourceRef: 'operator-reviewed-availability-source',
    verificationMethod: 'admin-attestation-v1',
    verifiedBy: 'catalog-admin',
    verifiedAt: '2026-10-01T00:00:00.000Z',
  }

  it('keeps development sample prices separate from verified records', () => {
    const sampleProduct = developmentProducts[0]

    expect(sampleProduct.samplePrice).toEqual({ amount: 89.00, currency: 'USD' })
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
      amount: 89.00,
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
      baseCurrency: 'NGN', priceKobo: 1200000, priceVerification: verifiedPrice,
      availability: verifiedAvailability, inventory: { trackingMode: 'tracked', quantity: 4 },
    }]
    const draft = { ...verified[0], id: 'draft', status: 'draft' }
    const missingAvailability = { ...verified[0], id: 'unknown-inventory', inventory: { status: 'unverified' } }

    expect(selectCatalog('production', development, [...unverified, ...verified, draft, missingAvailability])).toEqual(verified)
    expect(selectCatalog('development', development, verified)).toBe(development)
    expect(selectCatalog('staging', development, verified)).toEqual([])
  })

  it('requires verified NGN pricing and a confirmation timestamp in production', () => {
    const product = {
      baseCurrency: 'NGN', priceKobo: 2500000, priceVerification: verifiedPrice,
    }

    expect(getCatalogPrice(product, {}, 'production')).toEqual({
      amount: 25000,
      currency: 'NGN',
      isSample: false,
    })
    expect(
      getCatalogPrice({ ...product, baseCurrency: 'USD' }, {}, 'production'),
    ).toBeNull()
    expect(
      getCatalogPrice({ ...product, priceVerification: { ...verifiedPrice, verifiedAt: null } }, {}, 'production'),
    ).toBeNull()
  })

  it('resolves explicit variant-specific NGN prices without guessing', () => {
    const product = {
      baseCurrency: 'NGN', priceKobo: 3000000, priceVerification: verifiedPrice,
      variants: [
        {
          name: 'Size',
          options: [
            { id: 'small', label: 'Small', status: 'active' },
            { id: 'large', label: 'Large', status: 'active', priceOverrideKobo: 3600000, priceVerification: verifiedPrice },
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
    const verified = { availability: verifiedAvailability, inventory: { trackingMode: 'tracked', quantity: 2 } }
    expect(getCatalogAvailability(verified, 'production')).toEqual({
      status: 'in-stock',
      verifiedAt: '2026-10-01T00:00:00.000Z',
    })
    expect(
      getCatalogAvailability({ inventory: { trackingMode: 'untracked', quantity: null }, availability: verifiedAvailability }, 'production'),
    ).toBeNull()
    expect(getCatalogAvailability(verified, 'development')).toBeNull()
  })

  it('uses the selected server-schema option price in integer kobo', () => {
    const product = {
      baseCurrency: 'NGN', priceKobo: 3000000, priceVerification: verifiedPrice,
      variants: [{
        id: 'size',
        name: 'Size',
        options: [{
          id: 'large',
          label: 'Large',
          status: 'active',
          priceOverrideKobo: 3600000,
          priceVerification: verifiedPrice,
        }],
      }],
    }

    expect(getCatalogPrice(product, { Size: 'large' }, 'production')).toEqual({
      amount: 36000,
      currency: 'NGN',
      isSample: false,
    })
  })
})
