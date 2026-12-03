function isLocalApiHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.startsWith('127.')
}

export function assertProductionApiBaseUrl(viteMode, apiBaseUrl) {
  if (viteMode !== 'production' || typeof apiBaseUrl !== 'string' || !apiBaseUrl.trim()) {
    return
  }

  let target
  try {
    target = new URL(apiBaseUrl.trim())
  } catch {
    return
  }

  if ((target.protocol === 'http:' || target.protocol === 'https:') && isLocalApiHost(target.hostname)) {
    throw new Error('Production builds cannot target a local API endpoint.')
  }
}
