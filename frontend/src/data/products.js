import { catalogProducts } from '@active-catalog'

// Product consumers use one active catalog. Production mode never
// falls back to development data if verified records are unavailable.
export const products = catalogProducts

export function getProductById(id) {
  return products.find((product) => product.id === id)
}

export function getProductBySlug(slug) {
  return products.find((product) => product.slug === slug)
}

// Kept as an internal compatibility helper for existing homepage
// imports; the selection is editorial, not a sales claim.
export function getBestSellers(limit = 8) {
  return products.filter((product) => product.isFeatured).slice(0, limit)
}

export function getProductsByCategory(categorySlug) {
  return products.filter((product) => product.categorySlug === categorySlug)
}

export function getFeaturedProducts(limit = 4) {
  return products.filter((product) => product.isFeatured).slice(0, limit)
}

export function getPersonalizedProducts(limit = 4) {
  const personalizedSlugs = [
    'personalized-teddy-bear',
    'personalized-photo-mug',
    'custom-love-letter-set',
  ]
  return products
    .filter((product) => personalizedSlugs.includes(product.slug))
    .slice(0, limit)
}
