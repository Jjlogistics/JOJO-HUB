import { toStorefrontProduct } from './catalogAdapter'
import { verifiedProducts } from './verifiedProducts'

export const catalogProducts = verifiedProducts
  .map(toStorefrontProduct)
  .filter(Boolean)
export const catalogLoadState = Object.freeze({ status: 'ready' })

// Stable snapshot reference — returning a new object literal from
// getCatalogSnapshot would trigger useSyncExternalStore infinite loops.
const snapshot = Object.freeze({
  products: catalogProducts,
  categories: [],
  status: catalogLoadState.status,
  message: catalogLoadState.message || '',
  source: 'mongo-api',
})

export function subscribeCatalog() {
  return () => {}
}

export function getCatalogSnapshot() {
  return snapshot
}

export function retryCatalogLoad() {
  return Promise.resolve()
}
