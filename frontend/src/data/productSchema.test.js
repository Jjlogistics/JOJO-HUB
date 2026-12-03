import { describe, expect, it } from 'vitest'
import { makeDraftProduct, parseNgnKobo, validateProduct, isPurchasableProduct } from './productSchema'

const validProduct = {
  id: 'gift-box',
  slug: 'gift-box',
  name: 'Gift box',
  description: 'A product description.',
  category: 'Gifts',
  subcategory: '',
  images: [{ url: '/products/gift-box.svg', altText: 'Green gift box' }],
  status: 'published',
  baseCurrency: 'NGN',
  priceKobo: 125000,
  priceVerification: { status: 'verified', sourceRef: 'reviewed-price-source', verificationMethod: 'admin-attestation-v1', verifiedBy: 'trusted-admin', verifiedAt: '2026-10-10T00:00:00Z' },
  variants: [],
  sku: 'GH-01',
  inventory: { trackingMode: 'tracked', quantity: 3 },
  availability: { status: 'verified', sourceRef: 'reviewed-inventory-source', verificationMethod: 'admin-attestation-v1', verifiedBy: 'trusted-admin', verifiedAt: '2026-10-10T00:00:00Z' },
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: 'trusted-admin',
  updatedBy: 'trusted-admin',
  revision: 1,
}

describe('catalog product schema', () => {
  it('parses decimal naira into integer kobo without floating point', () => {
    expect(parseNgnKobo('1250')).toBe(125000)
    expect(parseNgnKobo('1250.5')).toBe(125050)
    expect(parseNgnKobo('0')).toBeNull()
    expect(parseNgnKobo('-1')).toBeNull()
    expect(parseNgnKobo('1.999')).toBeNull()
  })

  it('rejects missing, negative and unsafe monetary values', () => {
    for (const priceKobo of [null, undefined, -1, 0, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(validateProduct({ ...validProduct, priceKobo }).valid).toBe(false)
    }
  })

  it('requires verified price, availability and complete imagery to publish', () => {
    expect(validateProduct(validProduct, { forPublication: true }).valid).toBe(true)
    expect(validateProduct({ ...validProduct, priceVerification: { status: 'unverified' } }, { forPublication: true }).valid).toBe(false)
    expect(validateProduct({ ...validProduct, availability: { status: 'unverified' } }, { forPublication: true }).valid).toBe(false)
    expect(validateProduct({ ...validProduct, images: [] }, { forPublication: true }).valid).toBe(false)
  })

  it('rejects invalid or duplicate variant identifiers and unverified overrides', () => {
    const variant = {
      id: 'size',
      name: 'Size',
      required: true,
      status: 'active',
      options: [{
        id: 'small',
        label: 'Small',
        priceOverrideKobo: null,
        sku: 'R-S',
        stockTrackingMode: 'tracked',
        stockQuantity: 2,
        status: 'active',
      }],
    }
    expect(validateProduct({ ...validProduct, variants: [variant] }).valid).toBe(true)
    expect(validateProduct({ ...validProduct, variants: [{ ...variant, id: 'bad id' }] }).valid).toBe(false)
    expect(validateProduct({ ...validProduct, variants: [variant, variant] }).valid).toBe(false)
    expect(validateProduct({
      ...validProduct,
      variants: [{ ...variant, options: [{ ...variant.options[0], stockQuantity: -1 }] }],
    }).valid).toBe(false)
    expect(validateProduct({
      ...validProduct,
      variants: [{
        ...variant,
        options: [{
          ...variant.options[0],
          priceOverrideKobo: 1500,
          priceVerification: {
            status: 'verified', sourceRef: 'reviewed-variant-price', verificationMethod: 'admin-attestation-v1',
            verifiedBy: 'trusted-admin', verifiedAt: '2026-10-10T00:00:00Z',
          },
        }],
      }],
    }).valid).toBe(true)
    expect(validateProduct({
      ...validProduct,
      variants: [{
        ...variant,
        options: [{
          ...variant.options[0],
          priceOverrideKobo: 1500,
          priceVerification: { status: 'verified', verifiedAt: '2026-10-10T00:00:00Z' },
        }],
      }],
    }).valid).toBe(false)
  })

  it('does not treat drafts, archives, or tracked zero stock as purchasable', () => {
    expect(isPurchasableProduct({ ...validProduct, status: 'draft' })).toBe(false)
    expect(isPurchasableProduct({ ...validProduct, status: 'archived' })).toBe(false)
    expect(isPurchasableProduct({ ...validProduct, inventory: { trackingMode: 'tracked', quantity: 0 } })).toBe(false)
    expect(isPurchasableProduct(validProduct)).toBe(true)
  })

  it('creates an unpriced and unverified draft without inventing commercial data', () => {
    const draft = makeDraftProduct({ id: 'new-item', adminId: 'admin-uid' })
    expect(draft.status).toBe('draft')
    expect(draft.priceKobo).toBeNull()
    expect(draft.priceVerification.status).toBe('unverified')
    expect(draft.availability.status).toBe('unverified')
    expect(draft.inventory.quantity).toBeNull()
    expect(validateProduct(draft).valid).toBe(true)
    expect(isPurchasableProduct(draft)).toBe(false)
  })

  it('requires complete administrator evidence and tracked stock for storefront readiness', () => {
    expect(validateProduct({
      ...validProduct,
      priceVerification: { status: 'verified', verifiedAt: '2026-10-10T00:00:00Z' },
    }, { forPublication: true }).valid).toBe(false)
    expect(isPurchasableProduct({ ...validProduct, inventory: { trackingMode: 'untracked', quantity: null } })).toBe(false)
  })
})
