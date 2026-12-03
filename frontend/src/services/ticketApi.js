import { apiClient } from './apiClient'

const CUSTOMER_API_BASE = '/api/customer/support'
const ADMIN_API_BASE = '/api/admin/support'

const TICKET_CATEGORIES = [
  { value: 'general', label: 'General enquiry' },
  { value: 'billing', label: 'Billing & payments' },
  { value: 'technical', label: 'Technical issue' },
  { value: 'order', label: 'Order question' },
  { value: 'account', label: 'Account & profile' },
  { value: 'other', label: 'Other' },
]

const TICKET_STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'pending', label: 'Pending' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
]

// ---------- Customer support API ----------

export async function createCustomerTicket({ category, subject, description, priority, customerName }) {
  const response = await apiClient.post(`${CUSTOMER_API_BASE}/tickets`, {
    category,
    subject,
    description,
    priority,
    customerName,
  })
  return response
}

export async function listCustomerTickets({ page = 1, limit = 20, status, search } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (status) params.set('status', status)
  if (search) params.set('search', search)
  const response = await apiClient.get(`${CUSTOMER_API_BASE}/tickets?${params}`)
  return response
}

export async function getCustomerTicket(ticketId) {
  if (typeof ticketId !== 'string' || !ticketId.trim()) {
    const error = new Error('A valid ticket identifier is required.')
    error.code = 'ticket/invalid-id'
    throw error
  }
  const response = await apiClient.get(
    `${CUSTOMER_API_BASE}/tickets/${encodeURIComponent(ticketId.trim())}`,
  )
  return response
}

export async function replyToCustomerTicket(ticketId, message) {
  if (typeof ticketId !== 'string' || !ticketId.trim()) {
    const error = new Error('A valid ticket identifier is required.')
    error.code = 'ticket/invalid-id'
    throw error
  }
  if (typeof message !== 'string' || !message.trim()) {
    const error = new Error('A message is required.')
    error.code = 'ticket/message-required'
    throw error
  }
  const response = await apiClient.post(
    `${CUSTOMER_API_BASE}/tickets/${encodeURIComponent(ticketId.trim())}/replies`,
    { message },
  )
  return response
}

// ---------- Admin support API ----------

export async function listAdminTickets({
  page = 1, limit = 20, status, category, priority, assignedTo, search, sort,
} = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (status) params.set('status', status)
  if (category) params.set('category', category)
  if (priority) params.set('priority', priority)
  if (assignedTo) params.set('assignedTo', assignedTo)
  if (search) params.set('search', search)
  if (sort) params.set('sort', sort)
  const response = await apiClient.get(`${ADMIN_API_BASE}/tickets?${params}`)
  return response
}

export async function getAdminTicket(ticketId) {
  if (typeof ticketId !== 'string' || !ticketId.trim()) {
    const error = new Error('A valid ticket identifier is required.')
    error.code = 'ticket/invalid-id'
    throw error
  }
  const response = await apiClient.get(`${ADMIN_API_BASE}/tickets/${encodeURIComponent(ticketId.trim())}`)
  return response
}

export async function replyToAdminTicket(ticketId, message, isInternal) {
  if (typeof ticketId !== 'string' || !ticketId.trim()) {
    const error = new Error('A valid ticket identifier is required.')
    error.code = 'ticket/invalid-id'
    throw error
  }
  if (typeof message !== 'string' || !message.trim()) {
    const error = new Error('A message is required.')
    error.code = 'ticket/message-required'
    throw error
  }
  const response = await apiClient.post(
    `${ADMIN_API_BASE}/tickets/${encodeURIComponent(ticketId.trim())}/replies`,
    { message, isInternal },
  )
  return response
}

export async function updateTicketStatus(ticketId, status) {
  if (typeof ticketId !== 'string' || !ticketId.trim()) {
    const error = new Error('A valid ticket identifier is required.')
    error.code = 'ticket/invalid-id'
    throw error
  }
  const response = await apiClient.patch(
    `${ADMIN_API_BASE}/tickets/${encodeURIComponent(ticketId.trim())}/status`,
    { status },
  )
  return response
}

export async function assignTicket(ticketId, adminId, adminName) {
  if (typeof ticketId !== 'string' || !ticketId.trim()) {
    const error = new Error('A valid ticket identifier is required.')
    error.code = 'ticket/invalid-id'
    throw error
  }
  if (typeof adminId !== 'string' || !adminId.trim()) {
    const error = new Error('An administrator identifier is required.')
    error.code = 'ticket/admin-id-required'
    throw error
  }
  const response = await apiClient.patch(
    `${ADMIN_API_BASE}/tickets/${encodeURIComponent(ticketId.trim())}/assign`,
    { adminId, adminName },
  )
  return response
}

export { TICKET_CATEGORIES, TICKET_STATUSES }
