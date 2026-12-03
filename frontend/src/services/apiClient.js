import { API_CLIENT_CONFIG, getRequestTimeout, isSafeReadMethod, updateEndpointTimeout } from '../config/apiClientConfig.js'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

let csrfToken = null
let csrfTokenPromise = null
const refreshPromises = new Map()

// Tracks in-flight mutation requests to prevent duplicate submissions while a
// request is pending. Keyed by a stable request fingerprint.
const pendingMutations = new Map()

export function getPendingMutationCount() {
  return pendingMutations.size
}

export function hasPendingMutation(method, path, body) {
  const key = fingerprintMutation(method, path, body)
  return pendingMutations.has(key)
}

function fingerprintMutation(method, path, body) {
  const bodyString = body != null ? JSON.stringify(body) : ''
  return `${method.toUpperCase()}|${path}|${bodyString}`
}

function registerMutation(method, path, body) {
  const key = fingerprintMutation(method, path, body)
  pendingMutations.set(key, Date.now())
  return key
}

function releaseMutation(key) {
  pendingMutations.delete(key)
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

class ApiError extends Error {
  constructor(message, { type, status, code, cause } = {}) {
    super(message, { cause })
    this.name = this.constructor.name
    this.type = type
    this.status = status
    this.code = code
  }
}

class ApiTimeoutError extends ApiError {
  constructor(message, options = {}) {
    super(message, { type: 'timeout', status: 504, code: 'REQUEST_TIMEOUT', ...options })
  }
}

class ApiNetworkError extends ApiError {
  constructor(message, options = {}) {
    super(message, { type: 'network', status: 0, code: 'NETWORK_ERROR', ...options })
  }
}

class ApiAbortedError extends ApiError {
  constructor(message, options = {}) {
    super(message, { type: 'aborted', status: 0, code: 'REQUEST_ABORTED', ...options })
  }
}

class ApiAuthError extends ApiError {
  constructor(message, options = {}) {
    super(message, { type: 'auth', status: 401, code: 'AUTHENTICATION_REQUIRED', ...options })
  }
}

class ApiForbiddenError extends ApiError {
  constructor(message, options = {}) {
    super(message, { type: 'forbidden', status: 403, code: 'FORBIDDEN', ...options })
  }
}

class ApiNotFoundError extends ApiError {
  constructor(message, options = {}) {
    super(message, { type: 'not_found', status: 404, code: 'NOT_FOUND', ...options })
  }
}

class ApiValidationError extends ApiError {
  constructor(message, options = {}) {
    super(message, { type: 'validation', status: 400, code: 'VALIDATION_ERROR', ...options })
  }
}

class ApiServerError extends ApiError {
  constructor(message, options = {}) {
    super(message, { type: 'server', status: 500, code: 'SERVER_ERROR', ...options })
  }
}

function classifyHttpError(status, message) {
  if (status === 401) return new ApiAuthError(message, { status })
  if (status === 403) return new ApiForbiddenError(message, { status })
  if (status === 404) return new ApiNotFoundError(message, { status })
  if (status === 400 || status === 422) return new ApiValidationError(message, { status })
  if (status >= 500) return new ApiServerError(message, { status })
  return new ApiError(message, { status })
}

function fetchCsrfToken() {
  if (csrfToken) return Promise.resolve(csrfToken)
  if (!csrfTokenPromise) {
    csrfTokenPromise = (async () => {
      const response = await fetch(`${API_BASE_URL}/api/csrf-token`, { credentials: 'include' })
      if (!response.ok) throw new Error('Failed to fetch CSRF token')
      const data = await response.json()
      if (typeof data.csrfToken !== 'string' || !data.csrfToken) {
        throw new Error('CSRF token response was invalid')
      }
      csrfToken = data.csrfToken
      return csrfToken
    })().finally(() => {
      csrfTokenPromise = null
    })
  }
  return csrfTokenPromise
}

export function resetCsrfToken() {
  csrfToken = null
  csrfTokenPromise = null
}

async function refreshSession(path) {
  const endpoint = path.startsWith('/api/admin/')
    ? '/api/admin/auth/refresh'
    : '/api/auth/refresh'
  if (!refreshPromises.has(endpoint)) {
    const request = (async () => {
      let csrf
      try {
        csrf = await fetchCsrfToken()
      } catch (error) {
        resetCsrfToken()
        throw new Error('CSRF token retrieval failed', { cause: error })
      }
      return fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrf },
        credentials: 'include',
      })
    })().finally(() => {
      refreshPromises.delete(endpoint)
    })
    refreshPromises.set(endpoint, request)
  }
  // Single-flight across browser tabs: multiple tabs can otherwise rotate the
  // refresh token concurrently, triggering server-side reuse detection and a
  // full logout. `navigator.locks` serialises the refresh per endpoint; when
  // unavailable (older browsers) we fall back to the in-tab promise above.
  const runRequest = async () => {
    const response = await refreshPromises.get(endpoint)
    if (!response.ok) throw new Error('Session refresh failed')
    return response
  }
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(`jojo-hub:refresh:${endpoint}`, { mode: 'exclusive' }, runRequest)
  }
  return runRequest()
}

function createTimeoutSignal(timeoutMs) {
  const controller = new AbortController()
  let settled = false
  const timeoutId = setTimeout(() => {
    if (!settled) {
      settled = true
      controller.abort()
    }
  }, timeoutMs)
  return { controller, timeoutId, markSettled: () => { settled = true } }
}

async function performFetch(path, options, timeoutMs) {
  const { controller, timeoutId, markSettled } = createTimeoutSignal(timeoutMs)
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, { ...options, signal: controller.signal })
    markSettled()
    clearTimeout(timeoutId)
    return response
  } catch (error) {
    markSettled()
    clearTimeout(timeoutId)
    if (error.name === 'AbortError') {
      throw new ApiTimeoutError(`Request timed out after ${timeoutMs}ms`, { cause: error })
    }
    throw new ApiNetworkError('Network error', { cause: error })
  }
}

function shouldRetry(error, attempt, maxRetries) {
  if (attempt >= maxRetries) return false
  if (error instanceof ApiNetworkError) return true
  if (error instanceof ApiServerError) return true
  return false
}

async function reauthenticate({ path, isRefreshEndpoint, isAuthEndpoint }) {
  if (isAuthEndpoint) return false
  if (isRefreshEndpoint) {
    resetCsrfToken()
    return true
  }
  try {
    await refreshSession(path)
    return true
  } catch {
    return false
  }
}

async function request(path, options = {}, retry = true, isReauthRetry = false) {
  const method = (options.method || 'GET').toUpperCase()
  const headers = new Headers(options.headers || {})
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')

  const isAuthEndpoint = path.startsWith('/api/auth/login') ||
    path.startsWith('/api/auth/register') ||
    path.startsWith('/api/v1/users/login') ||
    path.startsWith('/api/v1/users/register') ||
    path.startsWith('/api/admin/auth/login')
  const isRefreshEndpoint = path.startsWith('/api/auth/refresh') ||
    path.startsWith('/api/v1/users/refresh') ||
    path.startsWith('/api/admin/auth/refresh')

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !isAuthEndpoint) {
    const token = await fetchCsrfToken()
    headers.set('X-CSRF-Token', token)
  }

  // Cookie-based auth and CSRF require credentials to be sent on every request;
  // without this the browser omits the refresh/session cookies and refresh fails.
  const requestOptions = {
    ...options,
    method,
    headers,
    credentials: options.credentials || 'include',
  }

  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method) && !isAuthEndpoint
  if (isMutation) {
    const mutationKey = registerMutation(method, path, options.body)
    try {
      return await executeRequest(path, requestOptions, retry)
    } catch (error) {
      if (error instanceof ApiAuthError && !isReauthRetry &&
        await reauthenticate({ path, isRefreshEndpoint, isAuthEndpoint })) {
        return request(path, options, retry, true)
      }
      throw error
    } finally {
      releaseMutation(mutationKey)
    }
  }

  try {
    return await executeRequest(path, requestOptions, retry)
  } catch (error) {
    if (error instanceof ApiAuthError && !isReauthRetry &&
      await reauthenticate({ path, isRefreshEndpoint, isAuthEndpoint })) {
      return request(path, options, retry, true)
    }
    throw error
  }
}

async function executeRequest(path, options, retry) {
  const method = options.method || 'GET'
  const timeoutMs = getRequestTimeout(path)

  for (let attempt = 0; ; attempt += 1) {
    let response
    try {
      response = await performFetch(path, options, timeoutMs)
    } catch (error) {
      // Network/timeout failures are only retried for safe, idempotent reads.
      if (error instanceof ApiAbortedError) throw error
      if (!isSafeReadMethod(method) || !retry || !shouldRetry(error, attempt, API_CLIENT_CONFIG.MAX_READ_RETRIES)) {
        throw error
      }
      const backoff = API_CLIENT_CONFIG.RETRY_INITIAL_BACKOFF_MS * (2 ** attempt)
      await sleep(backoff)
      continue
    }
    // Any HTTP response (including 401) is handled here so the caller can decide
    // whether to re-authenticate; a body that cannot be parsed still yields a
    // correctly classified error rather than a parsing exception.
    return await handleResponse(response)
  }
}

async function readResponseBody(response) {
  const contentType = response.headers?.get?.('content-type') || ''
  try {
    if (contentType.includes('application/json')) return await response.json()
    return await response.text()
  } catch {
    return undefined
  }
}

async function handleResponse(response) {
  const data = await readResponseBody(response)

  if (!response.ok) {
    const message = typeof data?.error === 'object'
      ? data.error.message || data.error.code || response.statusText || 'Request failed'
      : data?.error || response.statusText || 'Request failed'
    const classified = classifyHttpError(response.status, message)
    if (typeof data?.error === 'object' && data.error.code) classified.code = data.error.code
    classified.status = response.status
    classified.data = data
    throw classified
  }
  return data
}

export const apiClient = {
  get: (path, options) => request(path, { ...options, method: 'GET' }),
  post: (path, body, options) => request(path, { ...options, method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  patch: (path, body, options) => request(path, { ...options, method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  put: (path, body, options) => request(path, { ...options, method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
  delete: (path, options) => request(path, { ...options, method: 'DELETE' }),
  fetchCsrfToken,
  resetCsrfToken,
  getPendingMutationCount,
  hasPendingMutation,
  updateEndpointTimeout,
}
