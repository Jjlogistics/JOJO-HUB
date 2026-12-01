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
    error.code = 'ALIEXPRESS_AUTH_TOKEN_MISSING'
    throw error
  }
  return idTokenGetter()
}

async function aliExpressFetch(path, { method = 'GET', body } = {}) {
  const token = await getIdToken()
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }
  const options = { method, headers }
  if (body) options.body = JSON.stringify(body)
  const response = await fetch(`${API_BASE_URL}/api/admin/aliexpress${path}`, options)
  const responseBody = await response.text()
  let parsed
  try {
    parsed = responseBody.length > 0 ? JSON.parse(responseBody) : {}
  } catch {
    parsed = { error: { code: 'INVALID_RESPONSE', message: 'Invalid response from server.' } }
  }
  if (!response.ok) {
    const message =
      parsed.error?.message || `AliExpress request failed (HTTP ${response.status}).`
    const error = new Error(message)
    error.code = parsed.error?.code || 'REQUEST_FAILED'
    error.status = response.status
    throw error
  }
  return parsed?.data ?? parsed
}

export async function getConnectionStatus() {
  return aliExpressFetch('/status')
}

export async function initiateAuthorization({ redirectUri } = {}) {
  return aliExpressFetch('/authorize', { method: 'POST', body: { redirectUri } })
}

export async function handleOAuthCallback({ code, state }) {
  return aliExpressFetch(`/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`, {
    method: 'GET',
  })
}

export async function refreshTokens() {
  return aliExpressFetch('/refresh', { method: 'POST' })
}

export async function disconnectIntegration() {
  return aliExpressFetch('/disconnect', { method: 'POST' })
}

export async function searchProducts(params) {
  return aliExpressFetch('/products/search', { method: 'POST', body: params })
}

export async function getProductDetails(params) {
  return aliExpressFetch('/products/details', { method: 'POST', body: params })
}

export async function queryFreight(params) {
  return aliExpressFetch('/freight/query', { method: 'POST', body: params })
}

export async function importProduct({ supplierProductId, productData }) {
  return aliExpressFetch('/products/import', {
    method: 'POST',
    body: { supplierProductId, productData },
  })
}

export async function updateImportedProduct({ supplierProductId, changes }) {
  return aliExpressFetch(`/products/import/${encodeURIComponent(supplierProductId)}`, {
    method: 'PATCH',
    body: { changes },
  })
}

export async function refreshImportedProduct({ supplierProductId, shipToCountry, targetCurrency }) {
  return aliExpressFetch(`/products/import/${encodeURIComponent(supplierProductId)}/refresh`, {
    method: 'POST',
    body: { shipToCountry, targetCurrency },
  })
}
