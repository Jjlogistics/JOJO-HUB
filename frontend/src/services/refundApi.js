import { apiClient } from './apiClient'

const CUSTOMER_API_BASE = '/api/customer/refunds'
const ADMIN_API_BASE = '/api/admin/refunds'

export const REFUND_REASONS = [
  { value: 'damaged_product', label: 'Damaged product' },
  { value: 'wrong_product', label: 'Wrong product delivered' },
  { value: 'missing_item', label: 'Missing item' },
  { value: 'significantly_different', label: 'Product significantly different from description' },
  { value: 'other', label: 'Other' },
]

export const REFUND_STATUSES = [
  { value: 'requested', label: 'Requested' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'additional_info_required', label: 'Additional Information Required' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'completed', label: 'Completed' },
]

// ---------- Customer refund API ----------

export async function getEligibleOrders({ page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  const response = await apiClient.get(`${CUSTOMER_API_BASE}/eligible-orders?${params}`)
  return response
}

export async function createRefundRequest({ orderId, reason, explanation, amountKobo }) {
  const response = await apiClient.post(`${CUSTOMER_API_BASE}`, {
    orderId,
    reason,
    explanation,
    amountKobo,
  })
  return response
}

export async function listCustomerRefunds({ page = 1, limit = 20, status } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (status) params.set('status', status)
  const response = await apiClient.get(`${CUSTOMER_API_BASE}?${params}`)
  return response
}

export async function getCustomerRefund(refundId) {
  if (typeof refundId !== 'string' || !refundId.trim()) {
    const error = new Error('A valid refund request identifier is required.')
    error.code = 'refund/invalid-id'
    throw error
  }
  const response = await apiClient.get(`${CUSTOMER_API_BASE}/${encodeURIComponent(refundId.trim())}`)
  return response
}

// ---------- Admin refund API ----------

export async function getAdminRefundStats() {
  const response = await apiClient.get(`${ADMIN_API_BASE}/stats`)
  return response
}

export async function listAdminRefunds({
  page = 1, limit = 20, status, search,
} = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (status) params.set('status', status)
  if (search) params.set('search', search)
  const response = await apiClient.get(`${ADMIN_API_BASE}?${params}`)
  return response
}

export async function getAdminRefund(refundId) {
  if (typeof refundId !== 'string' || !refundId.trim()) {
    const error = new Error('A valid refund request identifier is required.')
    error.code = 'refund/invalid-id'
    throw error
  }
  const response = await apiClient.get(`${ADMIN_API_BASE}/${encodeURIComponent(refundId.trim())}`)
  return response
}

export async function updateRefundStatus(refundId, { status, adminNotes }) {
  if (typeof refundId !== 'string' || !refundId.trim()) {
    const error = new Error('A valid refund request identifier is required.')
    error.code = 'refund/invalid-id'
    throw error
  }
  const response = await apiClient.patch(
    `${ADMIN_API_BASE}/${encodeURIComponent(refundId.trim())}/status`,
    { status, adminNotes },
  )
  return response
}