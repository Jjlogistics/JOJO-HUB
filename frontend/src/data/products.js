import { useSyncExternalStore } from 'react'
import * as activeCatalog from '@active-catalog'
import { categories as staticCategories } from './categories'

const catalogProducts = activeCatalog.catalogProducts
const catalogLoadState = activeCatalog.catalogLoadState

// Product consumers use one active catalog. Production mode never
// falls back to development data if verified records are unavailable.
export const products = catalogProducts
export { catalogLoadState }

const staticSnapshot = Object.freeze({
  products: catalogProducts,
  categories: staticCategories,
  status: catalogLoadState.status,
  message: catalogLoadState.message || '',
  source: 'sample',
})
const noopSubscribe = () => () => {}

export function useCatalogSnapshot() {
  return useSyncExternalStore(
    activeCatalog.subscribeCatalog || noopSubscribe,
    activeCatalog.getCatalogSnapshot || (() => staticSnapshot),
    activeCatalog.getCatalogSnapshot || (() => staticSnapshot),
  )
}

export const retryCatalogLoad = activeCatalog.retryCatalogLoad || (() => Promise.resolve())

export function getProductById(id) {
  return products.find((product) => product.id === id)
}

export function getProductBySlug(slug) {
  return products.find((product) => product.slug === slug)
}

// Editorially selected featured products. `isFeatured` is a curation
// flag set by an editor; it is not a sales-performance signal and must
// never be presented as a best-seller claim.
export function getFeaturedProducts(limit = 4) {
  return products.filter((product) => product.isFeatured).slice(0, limit)
}

// Verified best sellers require real sales data. No verified sales
// metrics exist on any product yet, so this returns an empty list
// rather than substituting editorial featured products for actual
// sales performance. When verified sales data becomes available it
// should be exposed on the product record (for example
// `product.sales.verifiedUnits`) and ranked here.
export function getBestSellers(limit = 8) {
  return products
    .filter((product) => {
      const units = product.sales?.verifiedUnits
      return Number.isSafeInteger(units) && units > 0
    })
    .sort((a, b) => b.sales.verifiedUnits - a.sales.verifiedUnits)
    .slice(0, limit)
}

export function getProductsByCategory(categorySlug) {
  return products.filter((product) => product.categorySlug === categorySlug)
}

// Personalized products are data-driven: any product that declares
// `personalization.enabled === true` qualifies automatically, so newly
// added products need no code change to appear here.
export function getPersonalizedProducts(limit = 4) {
  return products
    .filter((product) => product.personalization?.enabled === true)
    .slice(0, limit)
}