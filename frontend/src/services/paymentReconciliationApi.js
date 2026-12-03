import { apiClient } from './apiClient'

const ADMIN_API_BASE = '/api/admin/payment-transactions'

// Reconciliation workflow statuses (mirrors the backend paymentReconciliationModel).
export const RECONCILIATION_STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'matched', label: 'Matched' },
  { value: 'mismatched', label: 'Mismatched' },
  { value: 'under_investigation', label: 'Under Investigation' },
  { value: 'resolved', label: 'Resolved' },
]

// Administrative decisions that can be recorded against a transaction.
export const RECONCILIATION_DECISIONS = [
  { value: 'reconciled', label: 'Reconciled' },
  { value: 'pending_investigation', label: 'Pending Investigation' },
  { value: 'disputed', label: 'Disputed' },
]

// Supported payment methods surfaced by transaction monitoring.
export const PAYMENT_METHODS = [
  { value: 'card', label: 'Card' },
  { value: 'usdt', label: 'USDT' },
  { value: 'btc', label: 'BTC' },
  { value: 'eth', label: 'ETH' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
]

// Payment record statuses (mirrors the payments collection).
export const PAYMENT_STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'succeeded', label: 'Succeeded' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
]

// Integrity flags raised against a payment record.
export const PAYMENT_FLAGS = [
  { value: 'amount_mismatch', label: 'Amount mismatch' },
  { value: 'missing_reference', label: 'Missing reference' },
  { value: 'duplicate_reference', label: 'Duplicate reference' },
  { value: 'inconsistent_status', label: 'Inconsistent status' },
]

export async function getPaymentReconciliationStats() {
  const response = await apiClient.get(`${ADMIN_API_BASE}/stats`)
  return response
}

export async function listPaymentTransactions({
  page = 1, limit = 20, status, method, reconciliationStatus, reference, orderNumber, from, to,
} = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (status) params.set('status', status)
  if (method) params.set('method', method)
  if (reconciliationStatus) params.set('reconciliationStatus', reconciliationStatus)
  if (reference) params.set('reference', reference)
  if (orderNumber) params.set('orderNumber', orderNumber)
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const response = await apiClient.get(`${ADMIN_API_BASE}?${params}`)
  return response
}

export async function getPaymentTransaction(id) {
  if (typeof id !== 'string' || !id.trim()) {
    const error = new Error('A valid transaction identifier is required.')
    error.code = 'payment/invalid-id'
    throw error
  }
  const response = await apiClient.get(`${ADMIN_API_BASE}/${encodeURIComponent(id.trim())}`)
  return response
}

export async function recordReconciliationDecision(id, { status, decision, reason }) {
  if (typeof id !== 'string' || !id.trim()) {
    const error = new Error('A valid transaction identifier is required.')
    error.code = 'payment/invalid-id'
    throw error
  }
  const response = await apiClient.post(
    `${ADMIN_API_BASE}/${encodeURIComponent(id.trim())}/decision`,
    { status, decision, reason },
  )
  return response
}

export async function listReconciliationHistory({
  page = 1, limit = 20, status, decision, paymentId,
} = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (status) params.set('status', status)
  if (decision) params.set('decision', decision)
  if (paymentId) params.set('paymentId', paymentId)
  const response = await apiClient.get(`${ADMIN_API_BASE}/history?${params}`)
  return response
}

export async function listPaymentInvestigations({ page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  const response = await apiClient.get(`${ADMIN_API_BASE}/investigations?${params}`)
  return response
}