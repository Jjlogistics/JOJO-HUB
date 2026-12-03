function isLocalApiHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.startsWith('127.')
}

export function assertProductionApiBaseUrl(viteMode, apiBaseUrl) {
  if (viteMode !== 'production') return
  if (typeof apiBaseUrl !== 'string' || !apiBaseUrl.trim()) {
    throw new Error('Production builds require VITE_API_BASE_URL to point to the backend.')
  }

  let target
  try {
    target = new URL(apiBaseUrl.trim())
  } catch {
    throw new Error('VITE_API_BASE_URL must be an absolute HTTP(S) backend URL.')
  }

  if (!['http:', 'https:'].includes(target.protocol) ||
    target.username || target.password || target.pathname !== '/' || target.search || target.hash) {
    throw new Error('VITE_API_BASE_URL must be an HTTP(S) backend origin without credentials, path, query, or fragment.')
  }
  if (isLocalApiHost(target.hostname)) {
    throw new Error('Production builds cannot target a local API endpoint.')
  }
}
