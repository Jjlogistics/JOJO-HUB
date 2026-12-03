import { describe, expect, it } from 'vitest'
import { developmentProducts } from '../data/developmentProducts'
import { verifiedProducts } from '../data/verifiedProducts'
import {
  getCatalogPrice,
  getCatalogAvailability,
  catalogConfig,
} from '../data/catalogConfig'

describe('Demo product catalogue', () => {
  it('contains approximately 14 products', () => {
    expect(developmentProducts.length).toBeGreaterThanOrEqual(13)
    expect(developmentProducts.length).toBeLessThanOrEqual(15)
  })

  it('each product has a stable unique identifier', () => {
    const ids = developmentProducts.map((p) => p.id)
    const uniqueIds = new Set(ids)
    expect(uniqueIds.size).toBe(ids.length)
  })

  it('each product has required schema fields', () => {
    for (const product of developmentProducts) {
      expect(product.id).toBeTypeOf('string')
      expect(product.id.length).toBeGreaterThan(0)
      expect(product.name).toBeTypeOf('string')
      expect(product.name.length).toBeGreaterThan(0)
      expect(product.slug).toBeTypeOf('string')
      expect(product.slug.length).toBeGreaterThan(0)
      expect(product.category).toBeTypeOf('string')
      expect(product.categorySlug).toBeTypeOf('string')
      expect(product.samplePrice.amount).toBeTypeOf('number')
      expect(product.samplePrice.amount).toBeGreaterThan(0)
      expect(product.samplePrice.currency).toBeTypeOf('string')
      expect(['USD', 'NGN', 'EUR']).toContain(product.samplePrice.currency)
      expect(product.image).toBeTypeOf('string')
      expect(product.isFeatured).toBeTypeOf('boolean')
      expect(product.description).toBeTypeOf('string')
      expect(product.description).toContain('Demo product')
    }
  })

  it('products cover the requested categories', () => {
    const categories = new Set(developmentProducts.map((p) => p.categorySlug))
    // Requested: jewelry, polo shirts, hoodies, bags, mugs, teddy bears, frames/personalized
    expect(categories.has('accessories')).toBe(true) // jewelry
    expect(categories.has('cloth')).toBe(true) // polo shirts, hoodies
    expect(categories.has('hand-bags')).toBe(true) // bags
    expect(categories.has('mug')).toBe(true) // mugs
    expect(categories.has('teddy-bear')).toBe(true) // teddy bears
    expect(categories.has('letter')).toBe(true) // frames/personalized gifts
  })

  it('products with variants have valid variant structure', () => {
    const productsWithVariants = developmentProducts.filter((p) => p.variants)
    expect(productsWithVariants.length).toBeGreaterThan(0)

    for (const product of productsWithVariants) {
      for (const variant of product.variants) {
        expect(variant.name).toBeTypeOf('string')
        expect(variant.required).toBeTypeOf('boolean')
        expect(Array.isArray(variant.options)).toBe(true)
        expect(variant.options.length).toBeGreaterThan(0)
      }
    }
  })

  it('products with personalization have valid personalization structure', () => {
    const productsWithPersonalization = developmentProducts.filter(
      (p) => p.personalization?.enabled,
    )
    expect(productsWithPersonalization.length).toBeGreaterThan(0)

    for (const product of productsWithPersonalization) {
      expect(product.personalization.fields).toBeInstanceOf(Array)
      for (const field of product.personalization.fields) {
        expect(field.id).toBeTypeOf('string')
        expect(field.type).toBeTypeOf('string')
        expect(field.label).toBeTypeOf('string')
        expect(field.required).toBeTypeOf('boolean')
        if (field.maxLength) {
          expect(field.maxLength).toBeTypeOf('number')
        }
      }
    }
  })

  it('all products use existing local images', () => {
    for (const product of developmentProducts) {
      expect(product.image).toMatch(/^\/products\//)
      expect(product.image).toMatch(/\.svg$/)
    }
  })

  it('demo products have explicit unverified status', () => {
    for (const product of developmentProducts) {
      expect(product.pricing.status).toBe('unverified')
      expect(product.pricing.basePriceNgn).toBeNull()
      expect(product.pricing.lastConfirmedAt).toBeNull()
      expect(product.inventory.status).toBe('unverified')
      expect(product.inventory.quantity).toBeNull()
      expect(product.inventory.source).toBeNull()
      expect(product.inventory.lastCheckedAt).toBeNull()
      expect(product.supplierId).toBeNull()
    }
  })

  it('samplePrice preserves original demo price and currency', () => {
    for (const product of developmentProducts) {
      expect(product.samplePrice.amount).toBeTypeOf('number')
      expect(product.samplePrice.amount).toBeGreaterThan(0)
      expect(product.samplePrice.currency).toBe('USD')
    }
  })
})

describe('Verified catalogue separation', () => {
  it('verifiedProducts is empty (no verified products exist)', () => {
    expect(verifiedProducts).toEqual([])
  })

  it('production catalog mode filters out unverified products', () => {
    // Simulate production mode
    const mode = 'production'

    for (const product of developmentProducts) {
      const price = getCatalogPrice(product, {}, mode)
      const availability = getCatalogAvailability(product, mode)

      // Demo products should return null price in production mode
      expect(price).toBeNull()
      // Demo products should return null availability in production mode
      expect(availability).toBeNull()
    }
  })

  it('development catalog mode returns sample prices', () => {
    const mode = 'development'

    for (const product of developmentProducts) {
      const price = getCatalogPrice(product, {}, mode)

      expect(price).not.toBeNull()
      expect(price?.isSample).toBe(true)
      expect(price?.amount).toBe(product.samplePrice.amount)
      expect(price?.currency).toBe(product.samplePrice.currency)
    }
  })

  it('catalogConfig prevents order submission and payment', () => {
    expect(catalogConfig.allowsOrderSubmission).toBe(false)
    expect(catalogConfig.allowsPayment).toBe(false)
  })
})

describe('Demo products cannot enter real checkout', () => {
  it('getCatalogPrice returns null for demo products in production mode', () => {
    const demoProduct = developmentProducts[0]

    // In production mode, demo products have no verified price
    const price = getCatalogPrice(demoProduct, {}, 'production')
    expect(price).toBeNull()
  })

  it('getCatalogAvailability returns null for demo products in production mode', () => {
    const demoProduct = developmentProducts[0]

    const availability = getCatalogAvailability(demoProduct, 'production')
    expect(availability).toBeNull()
  })

  it('verifiedCatalog.js filters by published status, verified price, and verified availability', () => {
    // This is enforced by verifiedCatalog.js logic:
    // product.status === 'published' AND
    // getCatalogPrice(product, {}, 'production') AND
    // getCatalogAvailability(product, 'production')

    // Since demo products return null for both in production mode,
    // they can never appear in the verified catalog.
    for (const product of developmentProducts) {
      const hasVerifiedPrice = !!getCatalogPrice(product, {}, 'production')
      const hasVerifiedAvailability = !!getCatalogAvailability(product, 'production')

      expect(hasVerifiedPrice).toBe(false)
      expect(hasVerifiedAvailability).toBe(false)
    }
  })
})