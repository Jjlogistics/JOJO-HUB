import { apiClient } from './apiClient'

function asSupplierProduct(product) {
  return {
    ...product,
    supplierImages: product?.supplierImages || product?.images || [],
    supplierVariants: product?.supplierVariants || product?.variants || [],
    supplierCategory: product?.supplierCategory || product?.category || '',
    supplierBrand: product?.supplierBrand || product?.brand || '',
  }
}

export async function searchSupplierProducts({ keywords, pageNo = 1, pageSize = 20 }) {
  const query = new URLSearchParams({
    keywords: String(keywords || '').trim(),
    page: String(pageNo),
    limit: String(pageSize),
  })
  const response = await apiClient.get(`/api/admin/aliexpress/search?${query}`)
  const products = Array.isArray(response?.data) ? response.data : null
  if (!products) throw new Error('AliExpress search returned an invalid product list.')
  return { products: products.map(asSupplierProduct), pagination: response.pagination }
}

export async function getSupplierProductDetails({ supplierProductId }) {
  const response = await apiClient.get(`/api/admin/aliexpress/products/${encodeURIComponent(supplierProductId)}`)
  const product = response?.data
  if (!product || typeof product !== 'object') throw new Error('AliExpress product details are invalid.')
  return { product: asSupplierProduct(product) }
}

export async function importSupplierProduct({ supplierProductId, jojoHubId, product }) {
  const response = await apiClient.post('/api/admin/aliexpress/import', {
    supplierProductId,
    productId: jojoHubId,
    productData: product,
  })
  return response?.data || {}
}
