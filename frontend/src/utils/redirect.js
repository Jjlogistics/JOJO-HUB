export function getSafeRedirect(value, fallback = '/account') {
  if (typeof value !== 'string' || value.length === 0) {
    return fallback
  }
  if (!value.startsWith('/') || value.startsWith('//')) {
    return fallback
  }
  try {
    const url = new URL(value, window.location.origin)
    if (url.origin !== window.location.origin) {
      return fallback
    }
    return `${url.pathname}${url.search}`
  } catch {
    return fallback
  }
}