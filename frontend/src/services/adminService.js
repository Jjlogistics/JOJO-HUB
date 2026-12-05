import { apiClient } from './apiClient'

const ADMIN_API_BASE = '/api/admin'

export async function adminLogin(email, password) {
  const response = await apiClient.post(`${ADMIN_API_BASE}/auth/login`, { email, password })
  return response
}

export async function adminLogout() {
  const response = await apiClient.post(`${ADMIN_API_BASE}/auth/logout`)
  return response
}

export async function getAdminMe() {
  const response = await apiClient.get(`${ADMIN_API_BASE}/auth/me`)
  return response
}

// Products
export async function listProducts({ page = 1, limit = 50, status, search, sort, verificationStatus } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (status) params.set('status', status)
  if (search) params.set('search', search)
  if (sort) params.set('sort', sort)
  if (verificationStatus) params.set('verificationStatus', verificationStatus)
  return apiClient.get(`${ADMIN_API_BASE}/catalog/products?${params}`)
}

export async function createProduct(product) {
  return apiClient.post(`${ADMIN_API_BASE}/catalog/products`, product)
}

export async function updateProduct(id, product) {
  return apiClient.patch(`${ADMIN_API_BASE}/catalog/products/${encodeURIComponent(id)}`, product)
}

export async function setProductStatus(id, { status }) {
  return apiClient.patch(`${ADMIN_API_BASE}/catalog/products/${encodeURIComponent(id)}/status`, { status })
}

export async function getVerificationQueue({ page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  return apiClient.get(`${ADMIN_API_BASE}/catalog/products/verification-queue?${params}`)
}

export async function verifyProduct(id, { inspectionNotes } = {}) {
  return apiClient.patch(`${ADMIN_API_BASE}/catalog/products/${encodeURIComponent(id)}/verify`, { inspectionNotes })
}

export async function rejectProduct(id, { rejectionReason, inspectionNotes } = {}) {
  return apiClient.patch(`${ADMIN_API_BASE}/catalog/products/${encodeURIComponent(id)}/reject`, { rejectionReason, inspectionNotes })
}

export async function bulkVerifyProducts({ productIds, inspectionNotes } = {}) {
  return apiClient.post(`${ADMIN_API_BASE}/catalog/products/bulk-verify`, { productIds, inspectionNotes })
}

// Administrators
export async function listAdmins({ page = 1, limit = 20, role } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (role) params.set('role', role)
  return apiClient.get(`${ADMIN_API_BASE}/users?${params}`)
}

export async function getAdmin(id) {
  return apiClient.get(`${ADMIN_API_BASE}/users/${encodeURIComponent(id)}`)
}

export async function createAdmin({ email, role, name }) {
  return apiClient.post(`${ADMIN_API_BASE}/users`, { email, role, name })
}

export async function updateAdmin(id, { email, role, name }) {
  return apiClient.patch(`${ADMIN_API_BASE}/users/${encodeURIComponent(id)}`, { email, role, name })
}

export async function deleteAdmin(id) {
  return apiClient.delete(`${ADMIN_API_BASE}/users/${encodeURIComponent(id)}`)
}

// Categories
export async function listCategories() {
  return apiClient.get(`${ADMIN_API_BASE}/categories`)
}

export async function getCategory(id) {
  return apiClient.get(`${ADMIN_API_BASE}/categories/${encodeURIComponent(id)}`)
}

export async function createCategory({ name, slug, description, enabled, order, archived }) {
  return apiClient.post(`${ADMIN_API_BASE}/categories`, { name, slug, description, enabled, order, archived })
}

export async function updateCategory(id, { name, slug, description, enabled, order, archived }) {
  return apiClient.patch(`${ADMIN_API_BASE}/categories/${encodeURIComponent(id)}`, { name, slug, description, enabled, order, archived })
}

export async function deleteCategory(id) {
  return apiClient.delete(`${ADMIN_API_BASE}/categories/${encodeURIComponent(id)}`)
}

// Customers
export async function listCustomers({ page = 1, limit = 20, role, search } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (role) params.set('role', role)
  if (search) params.set('search', search)
  return apiClient.get(`${ADMIN_API_BASE}/customers?${params}`)
}

export async function getCustomer(id) {
  return apiClient.get(`${ADMIN_API_BASE}/customers/${encodeURIComponent(id)}`)
}

export async function updateCustomer(id, payload = {}) {
  return apiClient.patch(`${ADMIN_API_BASE}/customers/${encodeURIComponent(id)}`, payload)
}

export async function deleteCustomer(id) {
  return apiClient.delete(`${ADMIN_API_BASE}/customers/${encodeURIComponent(id)}`)
}

// Orders
export async function listOrders({ page = 1, limit = 20, status, paymentStatus, customerId } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (status) params.set('status', status)
  if (paymentStatus) params.set('paymentStatus', paymentStatus)
  if (customerId) params.set('customerId', customerId)
  return apiClient.get(`${ADMIN_API_BASE}/orders?${params}`)
}

export async function getOrder(orderId) {
  return apiClient.get(`${ADMIN_API_BASE}/orders/${encodeURIComponent(orderId)}`)
}

export async function updateOrder(orderId, { status, notes }) {
  return apiClient.patch(`${ADMIN_API_BASE}/orders/${encodeURIComponent(orderId)}`, { status, notes })
}

export async function getOrderTransitions(orderId) {
  return apiClient.get(`${ADMIN_API_BASE}/orders/${encodeURIComponent(orderId)}/transitions`)
}

// Inventory
export async function listInventory({ page = 1, limit = 50, trackingMode } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (trackingMode) params.set('trackingMode', trackingMode)
  return apiClient.get(`${ADMIN_API_BASE}/inventory?${params}`)
}

export async function getInventory(id) {
  return apiClient.get(`${ADMIN_API_BASE}/inventory/${encodeURIComponent(id)}`)
}

export async function updateInventory(id, { trackingMode, quantity, lowStockThreshold, reason }) {
  return apiClient.patch(`${ADMIN_API_BASE}/inventory/${encodeURIComponent(id)}`, { trackingMode, quantity, lowStockThreshold, reason })
}

// Promotions
export async function listPromotions() {
  return apiClient.get(`${ADMIN_API_BASE}/promotions`)
}

export async function getPromotion(id) {
  return apiClient.get(`${ADMIN_API_BASE}/promotions/${encodeURIComponent(id)}`)
}

export async function createPromotion({ code, discountType, discountValue, minOrderAmount, startsAt, expiresAt, usageLimit, active }) {
  return apiClient.post(`${ADMIN_API_BASE}/promotions`, { code, discountType, discountValue, minOrderAmount, startsAt, expiresAt, usageLimit, active })
}

export async function updatePromotion(id, { code, discountType, discountValue, minOrderAmount, startsAt, expiresAt, usageLimit, active }) {
  return apiClient.patch(`${ADMIN_API_BASE}/promotions/${encodeURIComponent(id)}`, { code, discountType, discountValue, minOrderAmount, startsAt, expiresAt, usageLimit, active })
}

export async function deletePromotion(id) {
  return apiClient.delete(`${ADMIN_API_BASE}/promotions/${encodeURIComponent(id)}`)
}

// Settings
export async function getSettings() {
  return apiClient.get(`${ADMIN_API_BASE}/settings`)
}

export async function updateSettings(payload = {}) {
  return apiClient.patch(`${ADMIN_API_BASE}/settings`, payload)
}

export async function getSettingsHistory({ page = 1, limit = 50, category, adminId } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (category) params.set('category', category)
  if (adminId) params.set('adminId', adminId)
  return apiClient.get(`${ADMIN_API_BASE}/settings/history?${params}`)
}

// Activity Logs
export async function listActivityLogs({ page = 1, limit = 50, adminId, action, resourceType } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (adminId) params.set('adminId', adminId)
  if (action) params.set('action', action)
  if (resourceType) params.set('resourceType', resourceType)
  return apiClient.get(`${ADMIN_API_BASE}/activity?${params}`)
}

// Analytics
export async function getAnalyticsSummary({ from, to } = {}) {
  const params = new URLSearchParams()
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  return apiClient.get(`${ADMIN_API_BASE}/analytics/summary?${params}`)
}

export async function getSupplierStats() {
  return apiClient.get(`${ADMIN_API_BASE}/analytics/supplier-stats`)
}

export async function getAnalyticsOrdersOverTime({ from, to, interval = 'day' } = {}) {
  const params = new URLSearchParams({ interval })
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  return apiClient.get(`${ADMIN_API_BASE}/analytics/orders-over-time?${params}`)
}

export async function getAnalyticsCategoryDistribution() {
  return apiClient.get(`${ADMIN_API_BASE}/analytics/category-distribution`)
}

export async function getAnalyticsTopSellingProducts({ from, to, limit } = {}) {
  const params = new URLSearchParams()
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  if (limit) params.set('limit', String(limit))
  return apiClient.get(`${ADMIN_API_BASE}/analytics/top-selling-products?${params}`)
}

export async function getAnalyticsCustomerRegistrations({ from, to } = {}) {
  const params = new URLSearchParams()
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  return apiClient.get(`${ADMIN_API_BASE}/analytics/customer-registrations?${params}`)
}

export async function getAnalyticsLowStockProducts({ threshold } = {}) {
  const params = new URLSearchParams()
  if (threshold != null) params.set('threshold', String(threshold))
  return apiClient.get(`${ADMIN_API_BASE}/analytics/low-stock?${params}`)
}

// Suppliers
export async function listSuppliers({ page = 1, limit = 20, status, verificationStatus, search, country, category } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (status) params.set('status', status)
  if (verificationStatus) params.set('verificationStatus', verificationStatus)
  if (search) params.set('search', search)
  if (country) params.set('country', country)
  if (category) params.set('category', category)
  return apiClient.get(`${ADMIN_API_BASE}/suppliers?${params}`)
}

export async function getSupplier(id) {
  return apiClient.get(`${ADMIN_API_BASE}/suppliers/${encodeURIComponent(id)}`)
}

export async function createSupplier(payload) {
  return apiClient.post(`${ADMIN_API_BASE}/suppliers`, payload)
}

export async function updateSupplier(id, payload) {
  return apiClient.patch(`${ADMIN_API_BASE}/suppliers/${encodeURIComponent(id)}`, payload)
}

export async function updateSupplierStatus(id, { status }) {
  return apiClient.patch(`${ADMIN_API_BASE}/suppliers/${encodeURIComponent(id)}/status`, { status })
}

export async function verifySupplier(id, { verificationStatus, notes }) {
  return apiClient.patch(`${ADMIN_API_BASE}/suppliers/${encodeURIComponent(id)}/verify`, { verificationStatus, notes })
}

export async function deleteSupplier(id) {
  return apiClient.delete(`${ADMIN_API_BASE}/suppliers/${encodeURIComponent(id)}`)
}

export async function getSupplierVerificationHistory(id, { page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  return apiClient.get(`${ADMIN_API_BASE}/suppliers/${encodeURIComponent(id)}/verification-history?${params}`)
}

// Supplier product mapping
export async function listSupplierProducts(supplierId, { page = 1, limit = 20, isAvailable } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (isAvailable !== undefined) params.set('isAvailable', String(isAvailable))
  return apiClient.get(`${ADMIN_API_BASE}/suppliers/${encodeURIComponent(supplierId)}/products?${params}`)
}

export async function createSupplierProduct(supplierId, payload) {
  return apiClient.post(`${ADMIN_API_BASE}/suppliers/${encodeURIComponent(supplierId)}/products`, payload)
}

export async function updateSupplierProduct(supplierId, productId, payload) {
  return apiClient.patch(`${ADMIN_API_BASE}/suppliers/${encodeURIComponent(supplierId)}/products/${encodeURIComponent(productId)}`, payload)
}

export async function recordSupplierProductVerification(supplierId, productId, { notes } = {}) {
  return apiClient.patch(`${ADMIN_API_BASE}/suppliers/${encodeURIComponent(supplierId)}/products/${encodeURIComponent(productId)}/verify`, { notes })
}

export async function deleteSupplierProduct(supplierId, productId) {
  return apiClient.delete(`${ADMIN_API_BASE}/suppliers/${encodeURIComponent(supplierId)}/products/${encodeURIComponent(productId)}`)
}

// AliExpress OAuth
export async function getAliExpressConfig() {
  return apiClient.get(`${ADMIN_API_BASE}/aliexpress/config`)
}

export async function initiateAliExpressAuth() {
  const redirectUri = import.meta.env.VITE_ALIEXPRESS_REDIRECT_URI ||
    new URL('/admin/aliexpress/callback', import.meta.env.VITE_SITE_URL || window.location.origin).toString()
  return apiClient.post(`${ADMIN_API_BASE}/aliexpress/auth/initiate`, {
    redirectUri,
  })
}

export async function handleAliExpressCallback({ code, state, redirectUri }) {
  return apiClient.post(`${ADMIN_API_BASE}/aliexpress/auth/callback`, { code, state, redirectUri })
}