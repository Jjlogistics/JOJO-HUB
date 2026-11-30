import { useCallback, useEffect, useState } from 'react'
import { products as staticProducts } from '../data/products'
import { fetchCatalogProducts } from '../services/catalogService'

// Merge the static seed catalogue with live backend products.
//
// - Static products are always preserved (the editorial catalogue keeps working
//   even if the backend is unreachable).
// - A backend product overrides a static product with the same slug or id, so a
//   published MongoDB product replaces a seed placeholder instead of duplicating.
// - Backend-only products are appended.
// - Duplicate slugs/ids are removed.
export function mergeCatalogs(staticList, backendList) {
  const byKey = new Map()
  const order = []

  const keyFor = (product) => product?.slug || product?.id

  for (const product of staticList) {
    const key = keyFor(product)
    if (!key || byKey.has(key)) continue
    byKey.set(key, product)
    order.push(key)
  }
  for (const product of backendList) {
    const key = keyFor(product)
    if (!key) continue
    if (!byKey.has(key)) order.push(key)
    byKey.set(key, product)
  }

  return order.map((key) => byKey.get(key)).filter(Boolean)
}

export function useCatalog() {
  const [backendProducts, setBackendProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Initial + manual reload. State changes happen only inside async callbacks so
  // the effect never triggers a synchronous cascading render.
  const reload = useCallback(() => {
    setLoading(true)
    setError(null)
    fetchCatalogProducts()
      .then((items) => {
        setBackendProducts(items)
        setLoading(false)
      })
      .catch((cause) => {
        // A failed backend must never break the storefront: keep static data.
        setBackendProducts([])
        setError(cause)
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    let active = true
    fetchCatalogProducts()
      .then((items) => {
        if (!active) return
        setBackendProducts(items)
        setLoading(false)
      })
      .catch((cause) => {
        if (!active) return
        setBackendProducts([])
        setError(cause)
        setLoading(false)
      })
    return () => { active = false }
  }, [])

  const products = mergeCatalogs(staticProducts, backendProducts)

  return { products, loading, error, reload }
}