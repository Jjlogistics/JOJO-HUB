const MAX_QUANTITY = 99
const MERGE_JOURNAL_VERSION = 2

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function stableString(value) {
  if (Array.isArray(value)) return `[${value.map(stableString).join(',')}]`
  if (isPlainObject(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableString(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

function normalizeObject(value) {
  return isPlainObject(value) ? value : {}
}

function normalizeVariantKey(key) {
  return typeof key === 'string' ? key.trim().toLocaleLowerCase('en') : String(key || '').trim().toLocaleLowerCase('en')
}

function normalizeVariantValue(value) {
  return typeof value === 'string' ? value.trim() : value
}

function normalizePersonalizationValue(value) {
  if (typeof value === 'string') return value.trim()
  if (isPlainObject(value)) {
    const out = {}
    if (typeof value.fileName === 'string') out.fileName = value.fileName.trim()
    if (typeof value.fieldType === 'string') out.fieldType = value.fieldType
    return Object.keys(out).length ? out : JSON.parse(JSON.stringify(value))
  }
  return value
}

function normalizeVariants(selectedVariants) {
  const input = normalizeObject(selectedVariants)
  const out = {}
  for (const [key, value] of Object.entries(input)) {
    const normalizedKey = normalizeVariantKey(key)
    if (!normalizedKey) continue
    out[normalizedKey] = normalizeVariantValue(value)
  }
  return out
}

function normalizePersonalization(personalization) {
  const input = normalizeObject(personalization)
  const out = {}
  for (const [key, value] of Object.entries(input)) {
    if (typeof key !== 'string' || !key.trim()) continue
    const normalized = normalizePersonalizationValue(value)
    if (normalized === '' || normalized === undefined) continue
    out[key.trim()] = normalized
  }
  return out
}

function normalizeConfig(selectedVariants, personalization) {
  return {
    selectedVariants: normalizeVariants(selectedVariants),
    personalization: normalizePersonalization(personalization),
  }
}

export function cartConfigKey(productId, selectedVariants = {}, personalization = {}) {
  const config = normalizeConfig(selectedVariants, personalization)
  return `${String(productId || '').trim()}::${stableString(config.selectedVariants)}::${stableString(config.personalization)}`
}

function toGuestMergeItem(line) {
  if (!line || typeof line !== 'object') return null
  const productId = typeof line.productId === 'string' && line.productId.trim()
    ? line.productId.trim()
    : (typeof line.productSlug === 'string' && line.productSlug.trim() ? line.productSlug.trim() : null)
  if (!productId) return null
  const quantity = Number.isSafeInteger(line.quantity) && line.quantity > 0 ? Math.min(MAX_QUANTITY, line.quantity) : 1
  const config = normalizeConfig(line.selectedVariants, line.personalization)
  return {
    productId,
    quantity,
    selectedVariants: config.selectedVariants,
    personalization: config.personalization,
    name: line.productName || line.name || productId,
  }
}

function toMergeApiItem(item) {
  const body = { productId: item.productId, quantity: item.quantity }
  if (Object.keys(item.selectedVariants || {}).length > 0) body.selectedVariants = item.selectedVariants
  if (Object.keys(item.personalization || {}).length > 0) body.personalization = item.personalization
  return body
}

function aggregateGuestItems(guestItems) {
  const normalized = (Array.isArray(guestItems) ? guestItems : []).map(toGuestMergeItem).filter(Boolean)
  const byKey = new Map()
  for (const item of normalized) {
    const key = cartConfigKey(item.productId, item.selectedVariants, item.personalization)
    const existing = byKey.get(key)
    if (existing) existing.quantity = Math.min(MAX_QUANTITY, existing.quantity + item.quantity)
    else byKey.set(key, { key, ...item, sourceProductId: item.productId })
  }
  return [...byKey.values()]
}

function mergeIntentSignature(items) {
  return stableString(items.map((item) => ({
    productId: item.productId,
    quantity: item.quantity,
    selectedVariants: normalizeVariants(item.selectedVariants),
    personalization: normalizePersonalization(item.personalization),
  })))
}

function normalizeJournalItem(item) {
  const normalized = toGuestMergeItem(item)
  if (!normalized) return null
  const key = cartConfigKey(normalized.productId, normalized.selectedVariants, normalized.personalization)
  return {
    ...normalized,
    key,
    sourceProductId: typeof item?.sourceProductId === 'string' && item.sourceProductId.trim() ? item.sourceProductId.trim() : normalized.productId,
  }
}

function normalizeJournal(journal, uid) {
  if (!journal || typeof journal !== 'object' || journal.uid !== uid) return null
  if (journal.version !== MERGE_JOURNAL_VERSION || typeof journal.operationId !== 'string' || !journal.operationId.trim()) return null
  if (typeof journal.intentSignature !== 'string') return null
  const originalItems = Array.isArray(journal.originalItems) ? journal.originalItems.map(normalizeJournalItem).filter(Boolean) : null
  const items = Array.isArray(journal.items) ? journal.items.map(normalizeJournalItem).filter(Boolean) : []
  return {
    uid,
    version: MERGE_JOURNAL_VERSION,
    operationId: journal.operationId.trim(),
    intentSignature: journal.intentSignature,
    status: journal.status === 'submitted' ? 'submitted' : 'pending',
    // originalItems preserves the exact submitted payload for unknown outcomes/replay of the same operation.
    originalItems: originalItems && originalItems.length ? originalItems : items,
    // items tracks unresolved items for the current distinct retry intent (may be a subset).
    items,
  }
}

function createOperationId(uid) {
  if (globalThis.crypto?.randomUUID) return `merge-${uid}-${globalThis.crypto.randomUUID()}`
  const rand = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `merge-${uid}-${rand}`
}

const MAX_REVISION_RETRIES = 3

function errorCode(error) {
  return error?.code || error?.data?.error?.code || error?.data?.code || null
}

function isIdempotencyConflict(error) {
  return errorCode(error) === 'IDEMPOTENCY_KEY_REUSED' ||
    (error?.status === 409 && /idempotency.*(reused|different|already used)/i.test(String(error?.message || error?.data?.error?.message || '')))
}

function isRevisionConflict(error) {
  const code = errorCode(error)
  // CART_UPDATE_CONFLICT: safe to retry same op ID+payload (backend merge is idempotent/CAS).
  // CART_REVISION_INVALID: recoverable by reloading authoritative cart and retrying same op ID+payload (bounded).
  return error?.status === 409 && (code === 'CART_UPDATE_CONFLICT' || code === 'CART_REVISION_INVALID')
}

function isAmbiguousLineConflict(error) {
  return error?.status === 409 && errorCode(error) === 'CART_LINE_AMBIGUOUS'
}

function classify409(error) {
  if (isIdempotencyConflict(error)) return 'idempotency_conflict'
  if (isRevisionConflict(error)) return 'revision_conflict'
  if (isAmbiguousLineConflict(error)) return 'line_ambiguous'
  return errorCode(error) || 'conflict'
}

function isOutcomeUnknown(error) {
  if (!error) return true
  if (error?.status === 401 || error?.status === 403) return false
  if (isIdempotencyConflict(error) || error?.status === 409) return false
  if (error?.status >= 400 && error?.status < 500) return false
  return true // network/timeout/5xx/malformed client parse after unknown server state
}

function failureReasonForError(error, { unknown = false, revisionExhausted = false } = {}) {
  if (revisionExhausted) return 'cart_update_conflict'
  if (isAmbiguousLineConflict(error)) return 'cart_line_ambiguous'
  if (error?.status === 401) return 'authentication_required'
  if (error?.status === 403) return 'authorization_denied'
  if (isRevisionConflict(error)) return 'cart_update_conflict'
  if (unknown) return 'merge_outcome_unknown'
  return errorCode(error) || 'merge_failed'
}

function failureMessageForError(error, { unknown = false, revisionExhausted = false } = {}) {
  if (revisionExhausted) return 'Your cart changed repeatedly during merge. Please review your cart and retry.'
  if (isAmbiguousLineConflict(error)) return 'This cart item needs review because its configured line is ambiguous. Please review your cart.'
  if (isRevisionConflict(error)) return 'Your cart changed during merge. It will be retried safely with the same operation key.'
  if (unknown) return 'Cart merge response could not be confirmed. It will be retried safely with the same operation key.'
  return error?.message || 'Could not merge this cart item.'
}

function remainingFromUnmerged(journalItems, unmergedItems) {
  const remaining = []
  const used = new Set()
  for (const unmerged of Array.isArray(unmergedItems) ? unmergedItems : []) {
    const normalized = toGuestMergeItem(unmerged)
    if (!normalized) continue
    const key = cartConfigKey(normalized.productId, normalized.selectedVariants, normalized.personalization)
    let index = journalItems.findIndex((item, i) => !used.has(i) && cartConfigKey(item.productId, item.selectedVariants, item.personalization) === key)
    if (index < 0) index = journalItems.findIndex((item, i) => !used.has(i) && cartConfigKey(item.sourceProductId || item.productId, item.selectedVariants, item.personalization) === key)
    if (index >= 0) used.add(index)
    const journalItem = index >= 0 ? journalItems[index] : null
    remaining.push({
      ...(journalItem || normalized),
      key,
      productId: journalItem?.sourceProductId || normalized.productId,
      sourceProductId: journalItem?.sourceProductId || normalized.productId,
      quantity: Number.isSafeInteger(unmerged?.quantity) && unmerged.quantity > 0 ? Math.min(MAX_QUANTITY, unmerged.quantity) : (journalItem?.quantity ?? normalized.quantity),
      reason: unmerged?.reasonCode || unmerged?.reason || 'merge_unresolved',
      message: unmerged?.message,
    })
  }
  return remaining
}

function failedFromRemaining(remaining, reason, message) {
  return remaining.map((item) => ({
    ...item,
    reason: item.reason || reason || 'merge_failed',
    message: item.message || message || 'Could not merge this guest cart item.',
  }))
}

// Guest->server merge using backend idempotent POST /api/cart/merge + Idempotency-Key.
//
// Journal states (per UID):
// - submitted: original operation sent with operationId+originalItems; outcome may be unknown.
// - pending: operation result known to be unresolved/partial/conflict; unresolved items preserved.
// originalItems is NEVER changed for an existing operationId. unresolved subset retries get a
// NEW operationId only when the submitted payload/intent is genuinely different.
export async function mergeGuestCartIntoServer({
  uid,
  guestItems,
  mergeServerCart,
  loadServerCart,
  loadJournal,
  saveJournal,
  clearJournal,
}) {
  const aggregated = aggregateGuestItems(guestItems)
  const intentSignature = mergeIntentSignature(aggregated)
  const existing = normalizeJournal(loadJournal?.(uid), uid)
  const hasIntent = aggregated.length > 0

  if (!hasIntent && !existing) {
    clearJournal?.(uid)
    return { cart: await loadServerCart(), applied: 0, skipped: [], failed: [], unmerged: [], resolvedUnknown: 0, alreadyEmpty: true }
  }

  let operationId
  let submitItems
  let originalItems
  let preserveOriginalPayload = false

  if (existing && existing.status === 'submitted') {
    // Unknown outcome for the original submitted operation: ALWAYS retry SAME operationId + SAME original payload.
    // Never change payload for an existing operation ID (lost-response-safe; backend replay is authoritative).
    operationId = existing.operationId
    originalItems = existing.originalItems
    submitItems = existing.originalItems
    preserveOriginalPayload = true
  } else if (hasIntent) {
    if (existing && existing.intentSignature === intentSignature) {
      // Same unresolved/partial intent: retry same operationId + same payload.
      operationId = existing.operationId
      originalItems = existing.originalItems
      submitItems = existing.items.length ? existing.items : existing.originalItems
    } else {
      // New or materially different intent (including unresolved-only subset): new operationId.
      operationId = createOperationId(uid)
      originalItems = aggregated
      submitItems = aggregated
    }
  } else {
    // Guest cart cleared locally but journal persists: retry persisted intent safely.
    operationId = existing.operationId
    originalItems = existing.originalItems
    submitItems = existing.items.length ? existing.items : existing.originalItems
  }

  const journal = {
    uid,
    version: MERGE_JOURNAL_VERSION,
    operationId,
    intentSignature: preserveOriginalPayload ? existing.intentSignature : (hasIntent ? intentSignature : existing.intentSignature),
    status: 'submitted',
    originalItems,
    items: submitItems,
  }
  saveJournal?.(uid, journal)


  let lastError = null
  let revisionAttempts = 0
  while (true) {
    try {
      const response = await mergeServerCart(submitItems.map(toMergeApiItem), operationId)
      const cart = response?.data || await loadServerCart()
      const unmerged = Array.isArray(response?.unmergedItems) ? response.unmergedItems : []
      const remaining = remainingFromUnmerged(submitItems, unmerged)
      const applied = Math.max(0, submitItems.length - remaining.length)

      if (remaining.length === 0) {
        clearJournal?.(uid)
        return { cart, applied, skipped: [], failed: [], unmerged, resolvedUnknown: 0 }
      }

      saveJournal?.(uid, { ...journal, items: remaining, status: 'pending' })
      return { cart, applied, skipped: [], failed: failedFromRemaining(remaining), unmerged, resolvedUnknown: 0 }
    } catch (error) {
      if (isIdempotencyConflict(error)) {
        // Never generate replacement key or change payload for existing key; preserve operation/journal + guest data.
        saveJournal?.(uid, { ...journal, status: 'pending', items: preserveOriginalPayload ? originalItems : submitItems })
        return {
          cart: await loadServerCart().catch(() => ({ items: [], unavailableItems: [], revision: 0, itemCount: 0, subtotalKobo: 0, currency: 'NGN' })),
          applied: 0,
          skipped: [],
          failed: failedFromRemaining(
            preserveOriginalPayload ? originalItems : submitItems,
            'idempotency_conflict',
            'Cart merge could not be safely retried with the same operation key. Please review your cart.',
          ),
          unmerged: [],
          resolvedUnknown: 0,
          error,
        }
      }

      if (isAmbiguousLineConflict(error)) {
        // Do not guess configured line; preserve affected item/configuration.
        saveJournal?.(uid, { ...journal, status: 'pending', items: preserveOriginalPayload ? originalItems : submitItems })
        return {
          cart: await loadServerCart().catch(() => null),
          applied: 0,
          skipped: [],
          failed: failedFromRemaining(preserveOriginalPayload ? originalItems : submitItems, 'cart_line_ambiguous', failureMessageForError(error)),
          unmerged: [],
          resolvedUnknown: 0,
          error,
        }
      }

      if (isRevisionConflict(error)) {
        revisionAttempts++
        if (revisionAttempts <= MAX_REVISION_RETRIES) {
          // Reload authoritative cart; retry SAME operationId + SAME unchanged payload (bounded). Outcome still unknown until success.
          await loadServerCart().catch(() => null)
          continue
        }
        saveJournal?.(uid, { ...journal, status: 'pending', items: preserveOriginalPayload ? originalItems : submitItems })
        return {
          cart: await loadServerCart().catch(() => null),
          applied: 0,
          skipped: [],
          failed: failedFromRemaining(
            preserveOriginalPayload ? originalItems : submitItems,
            'cart_update_conflict',
            failureMessageForError(error, { revisionExhausted: true }),
          ),
          unmerged: [],
          resolvedUnknown: 0,
          error,
        }
      }

      // Any other 409: inspect meaning/code; do not auto-generate new operation ID. Preserve journal.
      if (error?.status === 409) {
        const reason = classify409(error)
        saveJournal?.(uid, { ...journal, status: 'pending', items: preserveOriginalPayload ? originalItems : submitItems })
        return {
          cart: await loadServerCart().catch(() => null),
          applied: 0,
          skipped: [],
          failed: failedFromRemaining(preserveOriginalPayload ? originalItems : submitItems, reason, error?.message || 'Cart merge conflict requires review.'),
          unmerged: [],
          resolvedUnknown: 0,
          error,
        }
      }

      // CART_INVALID_RESPONSE/malformed client parse or transport failure: server outcome may be unknown. Preserve SAME key.
      // Keep status=submitted for unknown outcomes so we can safely retry ORIGINAL opId+original payload.
      const unknown = isOutcomeUnknown(error) || error?.code === 'CART_INVALID_RESPONSE'
      const nextStatus = unknown ? 'submitted' : 'pending'
      saveJournal?.(uid, { ...journal, status: nextStatus, items: preserveOriginalPayload ? originalItems : submitItems })
      const serverCart = await loadServerCart().catch(() => null)
      return {
        cart: serverCart,
        applied: 0,
        skipped: [],
        failed: failedFromRemaining(
          preserveOriginalPayload ? originalItems : submitItems,
          failureReasonForError(error, { unknown }),
          failureMessageForError(error, { unknown }),
        ),
        unmerged: [],
        resolvedUnknown: 0,
        error: lastError,
      }
    }
  }
}

export { aggregateGuestItems, mergeIntentSignature, normalizeVariants, normalizePersonalization }

