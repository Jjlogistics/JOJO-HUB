import { describe, expect, it } from 'vitest'
import { toStorefrontProduct } from './catalogAdapter'
import { getCatalogAvailability, getCatalogPrice } from './catalogConfig'

const verifiedAt = new Date('2026-10-10T00:00:00.000Z')
const priceVerification = {
  status: 'verified',
  sourceRef: 'reviewed-price-source',
  verificationMethod: 'admin-attestation-v1',
  verifiedBy: 'catalog-admin',
  verifiedAt,
}
const availability = {
  status: 'verified',
  sourceRef: 'reviewed-inventory-source',
  verificationMethod: 'admin-attestation-v1',
  verifiedBy: 'catalog-admin',
  verifiedAt,
}

function publishedRecord(overrides = {}) {
  return {
    id: 'gift-box-01',
    slug: 'gift-box-01',
    name: 'Gift box',
    description: 'A reviewed gift box description.',
    category: 'Accessories',
    subcategory: null,
    images: [{ url: '/products/gift-box.svg', altText: 'Green gift box' }],
    status: 'published',
    baseCurrency: 'NGN',
    priceKobo: 125050,
    priceVerification,
    variants: [],
    sku: 'GB-01',
    inventory: { trackingMode: 'tracked', quantity: 3 },
    availability,
    specialDeliveryType: null,
    createdAt: verifiedAt,
    updatedAt: verifiedAt,
    createdBy: 'catalog-admin',
    updatedBy: 'catalog-admin',
    revision: 1,
    supplierPrice: 'private-test-fixture',
    supplierSourceUrl: 'private-test-fixture',
    ...overrides,
  }
}

describe('canonical catalog storefront adapter', () => {
  it('adapts verified backend kobo prices, images, variants and category fields without changing stored amounts', () => {
    const product = toStorefrontProduct(publishedRecord({
      variants: [{
        id: 'size', name: 'Size', required: true, status: 'active',
        options: [
          { id: 'small', label: 'Small', status: 'active', priceOverrideKobo: null, stockTrackingMode: 'tracked', stockQuantity: 2 },
          { id: 'large', label: 'Large', status: 'active', priceOverrideKobo: 150000, priceVerification, stockTrackingMode: 'tracked', stockQuantity: 1 },
          { id: 'retired', label: 'Retired', status: 'inactive', priceOverrideKobo: null, stockTrackingMode: 'untracked', stockQuantity: null },
          { id: 'unknown', label: 'Unknown stock', status: 'active', priceOverrideKobo: null, stockTrackingMode: 'untracked', stockQuantity: null },
          { id: 'sold-out', label: 'Sold out', status: 'active', priceOverrideKobo: null, stockTrackingMode: 'tracked', stockQuantity: 0 },
        ],
      }],
    }))

    expect(product).toMatchObject({
      id: 'gift-box-01', categorySlug: 'accessories', image: '/products/gift-box.svg',
      images: [{ url: '/products/gift-box.svg', altText: 'Green gift box' }], catalogPriceKobo: 125050,
    })
    expect(product).not.toHaveProperty('priceVerification')
    expect(product).not.toHaveProperty('availability')
    expect(product).not.toHaveProperty('inventory')
    expect(product).not.toHaveProperty('supplierPrice')
    expect(product).not.toHaveProperty('supplierSourceUrl')
    expect(product).not.toHaveProperty('createdBy')
    expect(product.variants[0].options.map(({ id }) => id)).toEqual(['small', 'large', 'unknown', 'sold-out'])
    expect(getCatalogPrice(product, {}, 'production')).toEqual({ amount: 1250.5, currency: 'NGN', isSample: false })
    expect(getCatalogPrice(product, { Size: 'large' }, 'production')).toEqual({ amount: 1500, currency: 'NGN', isSample: false })
  })

  it.each([
    ['draft', publishedRecord({ status: 'draft' })],
    ['archived', publishedRecord({ status: 'archived' })],
    ['unverified price', publishedRecord({ priceVerification: { status: 'unverified' } })],
    ['missing price evidence', publishedRecord({ priceVerification: { ...priceVerification, sourceRef: '' } })],
    ['untracked inventory', publishedRecord({ inventory: { trackingMode: 'untracked', quantity: null } })],
    ['unknown inventory', publishedRecord({ inventory: { trackingMode: 'unknown', quantity: null } })],
  ])('does not expose %s records to the customer catalog', (_label, record) => {
    expect(toStorefrontProduct(record)).toBeNull()
  })

  it('keeps published out-of-stock records visible with an unavailable state', () => {
    const product = toStorefrontProduct(publishedRecord({
      inventory: { trackingMode: 'tracked', quantity: 0 },
    }))
    expect(product).not.toBeNull()
    expect(product.catalogAvailability.status).toBe('out-of-stock')
    expect(getCatalogAvailability(product).status).toBe('out-of-stock')
  })

  it('retains required variants but marks unavailable options as unavailable', () => {
    const record = publishedRecord({
      variants: [{
        id: 'size', name: 'Size', required: true, status: 'active',
        options: [
          { id: 'unknown', label: 'Unknown', status: 'active', priceOverrideKobo: null, stockTrackingMode: 'untracked', stockQuantity: null },
          { id: 'sold-out', label: 'Sold out', status: 'active', priceOverrideKobo: null, stockTrackingMode: 'tracked', stockQuantity: 0 },
        ],
      }],
    })
    const product = toStorefrontProduct(record)
    expect(product.catalogAvailability.status).toBe('in-stock')
    expect(product.variants[0].options).toHaveLength(2)
    expect(product.variants[0].options.every((option) => option.available === false)).toBe(true)
  })

  it('does not let a special-delivery classification bypass product or variant availability', () => {
    const unavailable = toStorefrontProduct(publishedRecord({
      specialDeliveryType: 'fresh-flowers',
      inventory: { trackingMode: 'tracked', quantity: 0 },
    }))
    expect(unavailable.catalogAvailability.status).toBe('out-of-stock')
    expect(toStorefrontProduct(publishedRecord({
      specialDeliveryType: 'unsupported',
    }))).toBeNull()
  })

  it('retains stable identifiers and validated alt text without customer-visible stock quantities', () => {
    const product = toStorefrontProduct(publishedRecord())
    expect(product.id).toBe('gift-box-01')
    expect(product.images[0]).toEqual({ url: '/products/gift-box.svg', altText: 'Green gift box' })
    expect(product).not.toHaveProperty('inventory')
    expect(product).not.toHaveProperty('availability')
    expect(product).not.toHaveProperty('createdAt')
    expect(product).not.toHaveProperty('updatedAt')
    expect(product).not.toHaveProperty('updatedBy')
    expect(product).not.toHaveProperty('revision')
  })

  it('rejects actual-shaped published records with missing image alt text', () => {
    expect(toStorefrontProduct(publishedRecord({
      images: [{ url: '/products/gift-box.svg', altText: '  ' }],
    }))).toBeNull()
  })

  it('rejects variant price overrides that lack complete administrator verification', () => {
    const record = publishedRecord({
      variants: [{
        id: 'size', name: 'Size', required: true, status: 'active',
        options: [{ id: 'large', label: 'Large', status: 'active', priceOverrideKobo: 150000, priceVerification: { status: 'verified' }, stockTrackingMode: 'tracked', stockQuantity: 1 }],
      }],
    })
    expect(toStorefrontProduct(record)).toBeNull()
  })
})

describe('public catalog projection adapter', () => {
  const projection = {
    id: 'gift-box-01', slug: 'gift-box-01', name: 'Gift box',
    description: 'A reviewed gift box description.', category: 'Accessories',
    subcategory: '', status: 'published', categorySlug: 'accessories',
    images: [{ url: '/products/gift-box.svg', altText: 'Green gift box' }],
    image: '/products/gift-box.svg',
    variants: [{ id: 'size', name: 'Size', required: true, options: [{
      id: 'large', label: 'Large', status: 'active', priceOverrideKobo: 150000, priceVerified: true, available: true,
    }] }],
    baseCurrency: 'NGN', catalogPriceKobo: 125050, catalogProjectionVersion: 1,
    catalogAvailability: { status: 'in-stock' }, specialDeliveryType: null,
    deliveryClassification: 'standard',
  }

  it('accepts the server projection without reintroducing canonical fields', () => {
    const product = toStorefrontProduct(projection)
    expect(product).toEqual(projection)
    expect(product).not.toHaveProperty('inventory')
    expect(product).not.toHaveProperty('priceVerification')
    expect(getCatalogPrice(product, { Size: 'large' }, 'production')).toEqual({
      amount: 1500, currency: 'NGN', isSample: false,
    })
  })

  it('accepts an honest out-of-stock server projection without converting it to in-stock', () => {
    const product = toStorefrontProduct({
      ...projection,
      catalogAvailability: { status: 'out-of-stock' },
      variants: [{
        ...projection.variants[0],
        options: [{ ...projection.variants[0].options[0], available: false }],
      }],
    })
    expect(product.catalogAvailability).toEqual({ status: 'out-of-stock' })
    expect(product.variants[0].options[0].available).toBe(false)
  })

  it('rejects projection documents with extra private fields or invalid prices', () => {
    expect(toStorefrontProduct({ ...projection, inventory: { quantity: 9 } })).toBeNull()
    expect(toStorefrontProduct({ ...projection, catalogPriceKobo: 0 })).toBeNull()
    expect(toStorefrontProduct({
      ...projection,
      catalogAvailability: { status: 'in-stock', verificationEvidence: 'private' },
    })).toBeNull()
    expect(toStorefrontProduct({
      ...projection,
      variants: [{ ...projection.variants[0], options: [{ ...projection.variants[0].options[0], stockQuantity: 9 }] }],
    })).toBeNull()
  })
})
