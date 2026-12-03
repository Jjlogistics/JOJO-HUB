import { developmentProducts } from './developmentProducts'

export const catalogProducts = developmentProducts
export const catalogLoadState = Object.freeze({ status: 'ready' })

// Stable snapshot reference — returning a new object literal from
// getCatalogSnapshot would trigger useSyncExternalStore infinite loops.
const snapshot = Object.freeze({
  products: catalogProducts,
  categories: [],
  status: catalogLoadState.status,
  message: catalogLoadState.message || '',
  source: 'sample',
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
