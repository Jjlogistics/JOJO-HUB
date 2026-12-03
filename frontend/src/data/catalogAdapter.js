import { getCatalogAvailability, getCatalogPrice } from './catalogConfig'
import { validateProduct } from './productSchema'

function categorySlug(category) {
  return category.trim().toLocaleLowerCase('en').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

const PUBLIC_PRODUCT_FIELDS = new Set([
  'id', 'slug', 'name', 'description', 'category', 'subcategory', 'status',
  'categorySlug', 'images', 'image', 'variants', 'baseCurrency',
  'catalogPriceKobo', 'catalogProjectionVersion', 'catalogAvailability',
  'specialDeliveryType', 'deliveryClassification',
])

function adaptPublicProjection(record) {
  if (!record || Object.keys(record).some((field) => !PUBLIC_PRODUCT_FIELDS.has(field)) ||
    typeof record.id !== 'string' || typeof record.slug !== 'string' ||
    typeof record.name !== 'string' || !record.name.trim() ||
    typeof record.description !== 'string' || typeof record.category !== 'string' ||
    typeof record.subcategory !== 'string' || record.status !== 'published' ||
    typeof record.categorySlug !== 'string' || record.baseCurrency !== 'NGN' ||
    !Number.isSafeInteger(record.catalogPriceKobo) || record.catalogPriceKobo <= 0 ||
    record.catalogProjectionVersion !== 1 ||
    !['in-stock', 'out-of-stock'].includes(record.catalogAvailability?.status) ||
    Object.keys(record.catalogAvailability || {}).some((field) => field !== 'status') ||
    !Array.isArray(record.images) || record.images.length === 0 ||
    record.images.some((image) => !image || typeof image.url !== 'string' ||
      !(/^(?:\/(?:products|special-delivery)\/[A-Za-z0-9_-]+\.(?:png|jpe?g|webp|svg)|https:\/\/[^\s]+)$/i.test(image.url)) ||
      Object.keys(image).some((field) => !['url', 'altText'].includes(field)) ||
      typeof image.altText !== 'string' || !image.altText.trim() || image.altText.length > 250) ||
    typeof record.image !== 'string' || record.image !== record.images[0]?.url ||
    !Array.isArray(record.variants) ||
    (record.specialDeliveryType != null &&
      !['fresh-flowers', 'pizza-drink', 'dinner-box', 'cake'].includes(record.specialDeliveryType)) ||
    record.deliveryClassification !== (record.specialDeliveryType || 'standard')) return null

  const validVariants = record.variants.every((variant) =>
    variant && Object.keys(variant).every((field) => ['id', 'name', 'required', 'options'].includes(field)) &&
    typeof variant.id === 'string' && typeof variant.name === 'string' &&
    typeof variant.required === 'boolean' && Array.isArray(variant.options) &&
    variant.options.length > 0 && variant.options.every((option) =>
      option && ['id', 'label', 'status', 'priceOverrideKobo', 'priceVerified', 'available'].every((field) =>
        Object.hasOwn(option, field)) && Object.keys(option).every((field) =>
        ['id', 'label', 'status', 'priceOverrideKobo', 'priceVerified', 'available'].includes(field)) &&
      typeof option.id === 'string' && typeof option.label === 'string' &&
      option.status === 'active' && typeof option.priceVerified === 'boolean' &&
      typeof option.available === 'boolean' &&
      (option.priceOverrideKobo == null ||
        (Number.isSafeInteger(option.priceOverrideKobo) && option.priceOverrideKobo > 0 && option.priceVerified === true))))
  if (!validVariants) return null

  return {
    ...record,
    images: record.images.map((image) => ({ url: image.url, altText: image.altText })),
    variants: record.variants.map((variant) => ({
      ...variant,
      options: variant.options.map((option) => ({ ...option })),
    })),
  }
}

/**
 * Convert a published backend catalog record to the small view model used by
 * the storefront. The persisted MongoDB shape remains canonical: integer
 * kobo, attested evidence, and explicit inventory tracking.
 *
 * Records with untracked/unknown stock are intentionally omitted because the
 * current customer catalog has no honest way to represent that availability.
 */
export function toStorefrontProduct(record) {
  if (record?.catalogProjectionVersion === 1) return adaptPublicProjection(record)
  if (!record || record.status !== 'published' || !validateProduct(record, { forPublication: true }).valid) return null
  const price = getCatalogPrice(record, {}, 'production')
  const availability = getCatalogAvailability(record, 'production')
  if (!price || !availability) return null

  const images = record.images.map((image) => ({
    url: image.url,
    altText: image.altText,
  }))
  const variants = record.variants
    .filter((variant) => variant.status === 'active')
    .map((variant) => ({
      id: variant.id,
      name: variant.name,
      required: variant.required !== false,
      options: variant.options
        .filter((option) => option.status === 'active')
        .map((option) => ({
        id: option.id,
        label: option.label,
        status: 'active',
        priceOverrideKobo: option.priceOverrideKobo,
        priceVerified: option.priceVerification?.status === 'verified',
        available: availability.status === 'in-stock' &&
          option.stockTrackingMode === 'tracked' &&
          Number.isSafeInteger(option.stockQuantity) && option.stockQuantity > 0,
        })),
    }))
    .filter((variant) => variant.options.length > 0)

  return {
    id: record.id,
    slug: record.slug,
    name: record.name,
    description: record.description,
    category: record.category,
    subcategory: record.subcategory || '',
    status: 'published',
    categorySlug: categorySlug(record.category),
    images,
    image: images[0]?.url,
    variants,
    baseCurrency: 'NGN',
    catalogPriceKobo: record.priceKobo,
    catalogProjectionVersion: 1,
    catalogAvailability: { status: availability.status },
    specialDeliveryType: record.specialDeliveryType || null,
    deliveryClassification: record.specialDeliveryType || 'standard',
  }
}
