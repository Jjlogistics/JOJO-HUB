const CART_STORAGE_KEY = 'jojohub.cart'
const WISHLIST_STORAGE_KEY = 'jojohub.wishlist'

function safeParse(key) {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function buildCartLineKey(line) {
  const variants =
    line.selectedVariants && typeof line.selectedVariants === 'object'
      ? line.selectedVariants
      : {}
  const personalization =
    line.personalization && typeof line.personalization === 'object'
      ? line.personalization
      : {}

  const variantKey = Object.keys(variants)
    .sort()
    .map((name) => `${name}=${variants[name]}`)
    .join('&')

  const personalizationKey = Object.keys(personalization)
    .sort()
    .map((field) => {
      const value = personalization[field]
      const serialized =
        value !== null && typeof value === 'object'
          ? JSON.stringify(value)
          : String(value)
      return `${field}=${serialized}`
    })
    .join('&')

  return `${line.productId}::${variantKey}::${personalizationKey}`
}

export function loadCart() {
  const cart = safeParse(CART_STORAGE_KEY)
  if (!Array.isArray(cart)) return []
  return cart
    .filter((line) => line && line.productId)
    .map((line) => ({ ...line, key: line.key || buildCartLineKey(line) }))
}

export function saveCart(items) {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items))
  } catch {
    // Storage unavailable (private mode, quota) — cart stays in memory only.
  }
}

export function loadWishlist() {
  const ids = safeParse(WISHLIST_STORAGE_KEY)
  return Array.isArray(ids) ? ids : []
}

export function saveWishlist(ids) {
  try {
    window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(ids))
  } catch {
    // Storage unavailable (private mode, quota) — wishlist stays in memory only.
  }
}