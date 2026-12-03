// Mapbox Geocoding API configuration
// This module provides a testable way to access the access token
// without relying on import.meta.env directly in components

function getAccessToken() {
  return import.meta.env.VITE_MAPBOX_ACCESS_TOKEN
}

function isConfigured() {
  const token = getAccessToken()
  return typeof token === 'string' && token.length > 0
}

export { getAccessToken, isConfigured }