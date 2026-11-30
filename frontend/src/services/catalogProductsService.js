const API_BASE_URL =
  typeof import.meta.env.VITE_API_URL === 'string' && import.meta.env.VITE_API_URL.trim().length > 0
    ? import.meta.env.VITE_API_URL.trim()
    : ''

let idTokenGetter = null

export function setIdTokenGetter(getter) {
  idTokenGetter = getter
}

async function getIdToken() {
  if (!idTokenGetter) {
    const error = new Error('Firebase ID token is not available.')
    error.code = 'CATALOG_AUTH_TOKEN_MISSING'
    throw error
  }
  return idTokenGetter()
}

async function catalogFetch(path, { method = 'GET', body } = {}) {
  const token = await getIdToken()
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }
  const options = { method, headers }
  if (body) options.body = JSON.stringify(body)
  const response = await fetch(`${API_BASE_URL}/api/admin/catalog${path}`, options)
  const responseBody = await response.text()
  let parsed
  try {
    parsed = responseBody.length > 0 ? JSON.parse(responseBody) : {}
  } catch {
    parsed = { error: { code: 'INVALID_RESPONSE', message: 'Invalid response from server.' } }
  }
  if (!response.ok) {
    const error = new Error(parsed.error?.message || 'Catalog request failed.')
    error.code = parsed.error?.code || 'REQUEST_FAILED'
    error.status = response.status
    if (parsed.error?.errors) error.errors = parsed.error.errors
    throw error
  }
  return parsed
}

export async function listProducts({ status, verificationStatus, page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (verificationStatus) params.set('verificationStatus', verificationStatus)
  params.set('page', String(page))
  params.set('limit', String(limit))
  const result = await catalogFetch(`/products?${params.toString()}`)
  return {
    items: Array.isArray(result.data) ? result.data : [],
    pagination: result.pagination || null,
  }
}

export async function getVerificationQueue({ page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  const result = await catalogFetch(`/products/verification-queue?${params.toString()}`)
  return {
    items: Array.isArray(result.data) ? result.data : [],
    pagination: result.pagination || null,
  }
}

export async function updateProduct(id, changes) {
  const result = await catalogFetch(`/products/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: changes,
  })
  return result.data ?? result
}

export async function verifyProduct(id, { inspectionNotes } = {}) {
  const result = await catalogFetch(`/products/${encodeURIComponent(id)}/verify`, {
    method: 'PATCH',
    body: { inspectionNotes },
  })
  return result.data ?? result
}

export async function rejectProduct(id, { rejectionReason, inspectionNotes } = {}) {
  const result = await catalogFetch(`/products/${encodeURIComponent(id)}/reject`, {
    method: 'PATCH',
    body: { rejectionReason, inspectionNotes },
  })
  return result.data ?? result
}

export async function setProductStatus(id, status) {
  const result = await catalogFetch(`/products/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: { status },
  })
  return result.data ?? result
}