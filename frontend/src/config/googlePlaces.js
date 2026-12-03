// Google Places API configuration
// This module provides a testable way to access the API key
// without relying on import.meta.env directly in components

function getApiKey() {
  return import.meta.env.VITE_GOOGLE_PLACES_API_KEY
}

function isConfigured() {
  const key = getApiKey()
  return typeof key === 'string' && key.length > 0
}

export { getApiKey, isConfigured }