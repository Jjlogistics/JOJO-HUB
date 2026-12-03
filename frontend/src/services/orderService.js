import { apiClient } from './apiClient'

function disabledSubmission(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

export async function createOrder(data) {
  void data
  throw disabledSubmission('order/submission-disabled', 'Customer order submission is disabled.')
}

export async function initiateKorapayPayment(data) {
  void data
  throw disabledSubmission('payment/submission-disabled', 'Payment processing is disabled.')
}

export async function getCheckoutPromotionPreview(data) {
  void data
  throw disabledSubmission('order/promotion-preview-unavailable', 'Promotion previews are unavailable.')
}

function buildOrderQuery(params = {}) {
  const query = new URLSearchParams()
  const set = (key, value) => {
    if (value == null || value === '' || value === false) return
    query.set(key, String(value))
  }
  set('page', params.page ?? 1)
  set('limit', params.limit ?? 20)
  set('status', params.status)
  set('paymentStatus', params.paymentStatus)
  set('startAfter', params.startAfter)
  return query.toString()
}

function parseOrderResponse(response) {
  const data = Array.isArray(response?.data) ? response.data : (Array.isArray(response?.orders) ? response.orders : null)
  if (!data ||
    !Number.isSafeInteger(response?.pagination?.totalPages) ||
    response.pagination.totalPages < 1 || response.pagination.totalPages > 10000 ||
    !Number.isSafeInteger(response.pagination.page) ||
    !Number.isSafeInteger(response.pagination.limit) ||
    !Number.isSafeInteger(response.pagination.total)) {
    throw new Error('Customer order response is invalid.')
  }
  return { orders: data, pagination: response.pagination }
}

export async function getCustomerOrders(params = {}) {
  const query = buildOrderQuery(params)
  const response = await apiClient.get(`/api/customer/orders?${query}`)
  return parseOrderResponse(response).orders
}

export async function getAllCustomerOrders() {
  const orders = []
  let page = 1
  let totalPages = 1
  do {
    const result = await getCustomerOrders({ page, limit: 100 })
    orders.push(...result)
    totalPages = result.length < 100 ? page : totalPages + 1
    page += 1
  } while (page <= totalPages && orders.length < 10000)
  return orders
}

export async function getCustomerOrderById(orderId) {
  if (typeof orderId !== 'string' || !orderId.trim()) {
    const error = new Error('A valid order identifier is required.')
    error.code = 'order/invalid-id'
    throw error
  }
  const response = await apiClient.get(`/api/customer/orders/${encodeURIComponent(orderId.trim())}`)
  const order = response?.data
  if (!order || order.id !== orderId) {
    const error = new Error('Customer order response is invalid.')
    error.code = 'order/invalid-response'
    throw error
  }
  return order
}