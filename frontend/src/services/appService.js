const CART_STORAGE_KEY = 'jojohub.cart'
const WISHLIST_STORAGE_KEY = 'jojohub.wishlist'
const CART_MERGE_JOURNAL_PREFIX = 'jojohub.cartMergeJournal.'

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
  if (!Array.isArray(ids)) return []
  const normalized = []
  const seen = new Set()
  for (const id of ids) {
    if (typeof id === 'string') {
      const trimmed = id.trim()
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed)
        normalized.push(trimmed)
      }
    }
  }
  return normalized
}

export function saveWishlist(ids) {
  try {
    if (!Array.isArray(ids)) {
      window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify([]))
      return
    }
    const normalized = []
    const seen = new Set()
    for (const id of ids) {
      if (typeof id === 'string') {
        const trimmed = id.trim()
        if (trimmed && !seen.has(trimmed)) {
          seen.add(trimmed)
          normalized.push(trimmed)
        }
      }
    }
    window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(normalized))
  } catch {
    // Storage unavailable (private mode, quota) — wishlist stays in memory only.
  }
}

function cartMergeJournalKey(uid) {
  return `${CART_MERGE_JOURNAL_PREFIX}${String(uid || '').trim()}`
}

export function loadCartMergeJournal(uid) {
  if (typeof uid !== 'string' || !uid.trim()) return null
  const journal = safeParse(cartMergeJournalKey(uid))
  if (!journal || typeof journal !== 'object' || journal.uid !== uid) return null
  // v2: backend-idempotent merge intent { operationId, intentSignature, items }
  if (journal.version === 2 && typeof journal.operationId === 'string') return journal
  // legacy v1 per-config entries
  if (Array.isArray(journal.entries)) return journal
  return null
}

export function saveCartMergeJournal(uid, journal) {
  if (typeof uid !== 'string' || !uid.trim()) return false
  try {
    window.localStorage.setItem(cartMergeJournalKey(uid), JSON.stringify(journal))
    return true
  } catch {
    return false
  }
}

export function clearCartMergeJournal(uid) {
  if (typeof uid !== 'string' || !uid.trim()) return
  try { window.localStorage.removeItem(cartMergeJournalKey(uid)) } catch { /* ignore */ }
}