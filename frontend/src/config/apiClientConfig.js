export const API_CLIENT_CONFIG = {
  DEFAULT_TIMEOUT_MS: 30000,
  MAX_READ_RETRIES: 2,
  RETRY_INITIAL_BACKOFF_MS: 500,
  // Per-endpoint timeout overrides (in milliseconds). Endpoints not listed
  // here fall back to DEFAULT_TIMEOUT_MS. Values can be changed at runtime
  // via updateEndpointTimeout() without touching unrelated files.
  ENDPOINT_TIMEOUTS: Object.freeze({
    '/api/health': 5000,
    '/api/csrf-token': 5000,
    '/api/auth/login': 15000,
    '/api/auth/register': 60000,
    '/api/auth/refresh': 10000,
    '/api/catalog': 15000,
    '/api/admin/catalog': 20000,
    '/api/customer': 20000,
    '/api/cart': 15000,
  }),
}

export function getRequestTimeout(path) {
  if (typeof path !== 'string') return API_CLIENT_CONFIG.DEFAULT_TIMEOUT_MS
  // Match the longest configured prefix that the path starts with so that
  // /api/catalog/products uses the /api/catalog timeout, not the default.
  let bestPrefix = ''
  let bestTimeout = API_CLIENT_CONFIG.DEFAULT_TIMEOUT_MS
  for (const [prefix, timeout] of Object.entries(API_CLIENT_CONFIG.ENDPOINT_TIMEOUTS)) {
    if (path.startsWith(prefix) && prefix.length > bestPrefix.length) {
      bestPrefix = prefix
      bestTimeout = timeout
    }
  }
  return bestTimeout
}

export function isSafeReadMethod(method) {
  if (typeof method !== 'string' || method.length === 0) return false
  return ['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())
}

export function updateEndpointTimeout(prefix, timeoutMs) {
  if (typeof prefix !== 'string' || !prefix.startsWith('/')) {
    throw new Error('Endpoint timeout prefix must start with /')
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error('Endpoint timeout must be a positive integer')
  }
  // Mutate a shallow-copied config so existing imports keep working.
  API_CLIENT_CONFIG.ENDPOINT_TIMEOUTS = Object.freeze({
    ...API_CLIENT_CONFIG.ENDPOINT_TIMEOUTS,
    [prefix]: timeoutMs,
  })
}
