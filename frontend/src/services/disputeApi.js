import { apiClient } from './apiClient'

const CUSTOMER_API_BASE = '/api/customer/disputes'
const ADMIN_API_BASE = '/api/admin/disputes'

export const DISPUTE_CATEGORIES = [
  { value: 'product_quality', label: 'Product quality' },
  { value: 'delivery_issue', label: 'Delivery issue' },
  { value: 'billing', label: 'Billing' },
  { value: 'service', label: 'Service' },
  { value: 'other', label: 'Other' },
]

export const DISPUTE_STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'under_investigation', label: 'Under Investigation' },
  { value: 'awaiting_customer', label: 'Awaiting Customer' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
]

// ---------- Customer dispute API ----------

export async function createDispute({ orderId, category, description, evidence }) {
  const response = await apiClient.post(`${CUSTOMER_API_BASE}`, {
    orderId,
    category,
    description,
    evidence,
  })
  return response
}

export async function listCustomerDisputes({ page = 1, limit = 20, status } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (status) params.set('status', status)
  const response = await apiClient.get(`${CUSTOMER_API_BASE}?${params}`)
  return response
}

export async function getCustomerDispute(disputeId) {
  if (typeof disputeId !== 'string' || !disputeId.trim()) {
    const error = new Error('A valid dispute identifier is required.')
    error.code = 'dispute/invalid-id'
    throw error
  }
  const response = await apiClient.get(`${CUSTOMER_API_BASE}/${encodeURIComponent(disputeId.trim())}`)
  return response
}

export async function addDisputeMessage(disputeId, message) {
  if (typeof disputeId !== 'string' || !disputeId.trim()) {
    const error = new Error('A valid dispute identifier is required.')
    error.code = 'dispute/invalid-id'
    throw error
  }
  if (typeof message !== 'string' || !message.trim()) {
    const error = new Error('A message is required.')
    error.code = 'dispute/message-required'
    throw error
  }
  const response = await apiClient.post(
    `${CUSTOMER_API_BASE}/${encodeURIComponent(disputeId.trim())}/messages`,
    { message },
  )
  return response
}

// ---------- Admin dispute API ----------

export async function getAdminDisputeStats() {
  const response = await apiClient.get(`${ADMIN_API_BASE}/stats`)
  return response
}

export async function listAdminDisputes({
  page = 1, limit = 20, status,
} = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (status) params.set('status', status)
  const response = await apiClient.get(`${ADMIN_API_BASE}?${params}`)
  return response
}

export async function getAdminDispute(disputeId) {
  if (typeof disputeId !== 'string' || !disputeId.trim()) {
    const error = new Error('A valid dispute identifier is required.')
    error.code = 'dispute/invalid-id'
    throw error
  }
  const response = await apiClient.get(`${ADMIN_API_BASE}/${encodeURIComponent(disputeId.trim())}`)
  return response
}

export async function updateDispute(disputeId, { status, resolution, message }) {
  if (typeof disputeId !== 'string' || !disputeId.trim()) {
    const error = new Error('A valid dispute identifier is required.')
    error.code = 'dispute/invalid-id'
    throw error
  }
  const response = await apiClient.patch(
    `${ADMIN_API_BASE}/${encodeURIComponent(disputeId.trim())}`,
    { status, resolution, message },
  )
  return response
}