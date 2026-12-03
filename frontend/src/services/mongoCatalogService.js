import { apiClient } from './apiClient'
import { toStorefrontProduct } from '../data/catalogAdapter'

function buildCatalogQuery(params = {}) {
  const query = new URLSearchParams()
  const set = (key, value) => {
    if (value == null || value === '' || value === false) return
    query.set(key, String(value))
  }
  set('page', params.page ?? 1)
  set('limit', params.limit ?? 20)
  set('search', typeof params.search === 'string' ? params.search.trim() : params.search)
  set('categorySlug', params.categorySlug || params.category)
  set('subcategorySlug', params.subcategorySlug || params.subcategory)
  set('minPriceKobo', params.minPriceKobo)
  set('maxPriceKobo', params.maxPriceKobo)
  set('availability', params.availability)
  set('sort', params.sort)
  return query.toString()
}

function parseProductsResponse(response) {
  const data = Array.isArray(response?.data) ? response.data : (Array.isArray(response?.products) ? response.products : null)
  if (!data ||
    !Number.isSafeInteger(response?.pagination?.totalPages) ||
    response.pagination.totalPages < 1 || response.pagination.totalPages > 10000 ||
    !Number.isSafeInteger(response.pagination.page) ||
    !Number.isSafeInteger(response.pagination.limit) ||
    !Number.isSafeInteger(response.pagination.total)) {
    throw new Error('MongoDB catalogue response is invalid.')
  }
  const projectedProducts = data.map(toStorefrontProduct)
  if (projectedProducts.some((product) => !product)) {
    throw new Error('MongoDB catalogue contains an invalid public product.')
  }
  return { products: projectedProducts, pagination: response.pagination }
}

export async function searchMongoCatalog(params = {}) {
  const response = await apiClient.get(`/api/catalog/products?${buildCatalogQuery(params)}`)
  return parseProductsResponse(response)
}

export async function getMongoCatalog() {
  const products = []
  let page = 1
  let totalPages
  do {
    const result = await searchMongoCatalog({ page, limit: 50 })
    products.push(...result.products)
    totalPages = result.pagination.totalPages
    page += 1
  } while (page <= totalPages)
  return products
}

export async function getMongoCategories() {
  const response = await apiClient.get('/api/catalog/categories')
  if (!Array.isArray(response?.data) || response.data.some((category) =>
    !category || typeof category.id !== 'string' || !category.id ||
    typeof category.name !== 'string' || !category.name.trim() ||
    typeof category.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category.slug) ||
    !Array.isArray(category.subcategories) || category.subcategories.some((subcategory) =>
      !subcategory || typeof subcategory.name !== 'string' || !subcategory.name.trim() ||
      typeof subcategory.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(subcategory.slug)))) {
    throw new Error('MongoDB category response is invalid.')
  }
  return response.data
}

export async function getMongoProduct(identifier) {
  if (typeof identifier !== 'string' || !identifier.trim()) {
    throw new Error('Product identifier is invalid.')
  }
  const response = await apiClient.get(
    `/api/catalog/products/${encodeURIComponent(identifier.trim())}`,
  )
  const product = toStorefrontProduct(response?.data)
  if (!product) throw new Error('MongoDB product response is invalid.')
  return product
}
