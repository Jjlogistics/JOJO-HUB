import { describe, expect, it, vi } from 'vitest'
import { cartConfigKey, mergeGuestCartIntoServer, aggregateGuestItems } from './cartMerge'

function serverItem(productId, quantity, { selectedVariants = {}, personalization = {}, lineId } = {}) {
  return { lineId: lineId || `line-${productId}`, productId, quantity, selectedVariants, personalization, purchasable: true, unitPriceKobo: 10000, lineTotalKobo: quantity * 10000, currency: 'NGN' }
}
function cart(items, revision = 1) {
  return { userId: 'u1', items, unavailableItems: [], revision, itemCount: items.reduce((s, i) => s + i.quantity, 0), subtotalKobo: items.reduce((s, i) => s + (i.lineTotalKobo || i.quantity * 10000), 0), currency: 'NGN' }
}
function memoryJournal(initial = {}) {
  const store = new Map(Object.entries(initial))
  return {
    load: (uid) => store.get(uid) || null,
    save: (uid, journal) => { store.set(uid, structuredClone(journal)); return true },
    clear: (uid) => { store.delete(uid) },
    dump: (uid) => store.get(uid) || null,
  }
}
const guest = (productId, quantity, opts = {}) => ({ productId, quantity, selectedVariants: opts.selectedVariants || {}, personalization: opts.personalization || {}, name: opts.name || productId })
const conflict409 = (code, message = code) => Object.assign(new Error(message), { status: 409, code, data: { error: { code, message } } })

describe('cartMerge (backend idempotent merge, Part 4.1)', () => {
  it('sends merge items without client prices/UID and uses mergeServerCart with operation id', async () => {
    const mergeServerCart = vi.fn(async (items, operationId) => ({ data: cart([serverItem('p1', 5)]), unmergedItems: [], _meta: { items, operationId } }))
    const journal = memoryJournal()
    const result = await mergeGuestCartIntoServer({
      uid: 'u1', guestItems: [guest('p1', 2)], mergeServerCart, loadServerCart: async () => cart([]),
      loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear,
    })
    expect(mergeServerCart).toHaveBeenCalledTimes(1)
    const [items, operationId] = mergeServerCart.mock.calls[0]
    expect(items[0]).toEqual({ productId: 'p1', quantity: 2 })
    expect(items[0].unitPriceKobo).toBeUndefined()
    expect(items[0].uid).toBeUndefined()
    expect(typeof operationId).toBe('string')
    expect(result.failed).toHaveLength(0)
  })

  it('identity matching: same product different variants/personalization are distinct; casing/whitespace normalized', async () => {
    const merged = aggregateGuestItems([
      guest('p1', 1, { selectedVariants: { Size: ' M ' } }),
      guest('p1', 2, { selectedVariants: { size: 'M' } }),
      guest('p1', 1, { selectedVariants: { size: 'L' } }),
      guest('p1', 1, { personalization: { note: 'Ada' } }),
      guest('p1', 1, { personalization: { note: 'Ada' } }),
    ])
    expect(merged).toHaveLength(3)
    expect(merged.find((i) => i.selectedVariants?.size === 'M')?.quantity).toBe(3)
    expect(merged.find((i) => i.selectedVariants?.size === 'L')?.quantity).toBe(1)
    expect(merged.find((i) => i.personalization?.note === 'Ada')?.quantity).toBe(2)
    expect(cartConfigKey('p1', { Size: ' M ' }, {})).toBe(cartConfigKey('p1', { size: 'M' }, {}))
    expect(cartConfigKey('p1', { size: 'M' }, {})).not.toBe(cartConfigKey('p1', { size: 'L' }, {}))
  })

  it('partial merge identity: unavailable/invalid config/qty rejections map to exact original configs; no silent loss; no distinct-config merge', async () => {
    const mergeServerCart = vi.fn(async () => ({
      data: cart([serverItem('p1', 2, { selectedVariants: { size: 'M' } })]),
      unmergedItems: [
        { productId: 'p1', quantity: 1, selectedVariants: { SIZE: 'L ' }, reasonCode: 'INVALID_VARIANTS', message: 'invalid' },
        { productId: 'p1', quantity: 1, personalization: { note: 'Ada' }, reasonCode: 'QUANTITY_LIMIT', message: 'qty' },
        { productId: 'p2', quantity: 1, reasonCode: 'PRODUCT_NOT_FOUND', message: 'missing' },
      ],
    }))
    const journal = memoryJournal()
    const result = await mergeGuestCartIntoServer({
      uid: 'u1',
      guestItems: [guest('p1', 2, { selectedVariants: { size: 'M' } }), guest('p1', 1, { selectedVariants: { size: 'L' } }), guest('p1', 1, { personalization: { note: 'Ada' } }), guest('p2', 1)],
      mergeServerCart, loadServerCart: async () => cart([]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear,
    })
    expect(result.applied).toBe(1)
    expect(result.failed).toHaveLength(3)
    expect(result.failed.some((f) => f.productId === 'p1' && f.selectedVariants?.size === 'M')).toBe(false)
    expect(result.failed.some((f) => f.productId === 'p1' && f.selectedVariants?.size === 'L' && f.reason === 'INVALID_VARIANTS')).toBe(true)
    expect(result.failed.some((f) => f.productId === 'p1' && f.personalization?.note === 'Ada' && f.reason === 'QUANTITY_LIMIT')).toBe(true)
    expect(result.failed.some((f) => f.productId === 'p2' && f.reason === 'PRODUCT_NOT_FOUND')).toBe(true)
    expect(journal.dump('u1').items).toHaveLength(3)
  })

  it('lost response (original commits, response lost): retry uses SAME operationId + SAME original payload; server replay response completes safely', async () => {
    const calls = []
    const mergeServerCart = vi.fn(async (items, operationId) => {
      calls.push({ items: structuredClone(items), operationId })
      if (calls.length === 1) throw new Error('Network timeout') // request sent, response lost
      return { data: cart([serverItem('p1', 2), serverItem('p2', 1)]), unmergedItems: [] } // backend replay of original
    })
    const journal = memoryJournal()
    const first = await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2), guest('p2', 1)], mergeServerCart, loadServerCart: async () => cart([serverItem('p1', 2), serverItem('p2', 1)]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(first.failed[0].reason).toBe('merge_outcome_unknown')
    const second = await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2), guest('p2', 1)], mergeServerCart, loadServerCart: async () => cart([serverItem('p1', 2), serverItem('p2', 1)]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(calls[0].operationId).toBe(calls[1].operationId)
    expect(calls[0].items).toEqual(calls[1].items)
    expect(second.failed).toHaveLength(0)
    expect(second.cart.items.find((i) => i.productId === 'p1')?.quantity).toBe(2)
  })

  it('partial merge then unresolved-only retry: unresolved-only gets NEW operationId; original op ID/payload preserved for safe replay of original', async () => {
    const calls = []
    const mergeServerCart = vi.fn(async (items, operationId) => {
      calls.push({ items: structuredClone(items), operationId })
      if (calls.length === 1) return { data: cart([serverItem('p1', 2)]), unmergedItems: [{ productId: 'p2', quantity: 1, reasonCode: 'PRODUCT_UNAVAILABLE' }] }
      if (calls.length === 2) return { data: cart([serverItem('p1', 2), serverItem('p2', 1)]), unmergedItems: [] }
      return { data: cart([serverItem('p1', 2), serverItem('p2', 1)]), unmergedItems: [] }
    })
    const journal = memoryJournal()
    const partial = await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2), guest('p2', 1)], mergeServerCart, loadServerCart: async () => cart([]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(partial.failed).toHaveLength(1)
    expect(journal.dump('u1').originalItems).toHaveLength(2)

    const retryUnresolved = await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p2', 1)], mergeServerCart, loadServerCart: async () => cart([serverItem('p1', 2)]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(retryUnresolved.failed).toHaveLength(0)
    expect(calls[1].operationId).not.toBe(calls[0].operationId) // different payload => new op ID
    expect(calls[1].items).toEqual([{ productId: 'p2', quantity: 1 }])
  })

  it('after original submit unknown, a later unresolved-only guest snapshot still retries ORIGINAL op with ORIGINAL payload first (no payload change for existing op)', async () => {
    const calls = []
    const mergeServerCart = vi.fn(async (items, operationId) => {
      calls.push({ items: structuredClone(items), operationId })
      if (calls.length === 1) throw new Error('timeout')
      return { data: cart([serverItem('p1', 2), serverItem('p2', 1)]), unmergedItems: [] }
    })
    const journal = memoryJournal()
    await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2), guest('p2', 1)], mergeServerCart, loadServerCart: async () => cart([]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p2', 1)], mergeServerCart, loadServerCart: async () => cart([serverItem('p1', 2), serverItem('p2', 1)]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(calls[0].operationId).toBe(calls[1].operationId)
    expect(calls[1].items).toEqual(calls[0].items) // original unchanged payload replayed
  })

  it('restart/refresh: guest cleared but journal persists retries same operationId and original payload', async () => {
    const mergeServerCart = vi.fn(async () => {
      if (mergeServerCart.mock.calls.length === 1) throw new Error('timeout')
      return { data: cart([serverItem('p1', 2)]), unmergedItems: [] }
    })
    const journal = memoryJournal()
    await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2)], mergeServerCart, loadServerCart: async () => cart([]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    const opId = journal.dump('u1').operationId
    await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [], mergeServerCart, loadServerCart: async () => cart([serverItem('p1', 2)]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(mergeServerCart.mock.calls[1][1]).toBe(opId)
    expect(journal.dump('u1')).toBeNull()
  })

  it('malformed cart response preserves journal/guest data (no deletion on validation failure path)', async () => {
    const malformed = Object.assign(new Error('Cart service returned an invalid cart response.'), { code: 'CART_INVALID_RESPONSE' })
    const mergeServerCart = vi.fn(async () => { throw malformed })
    const journal = memoryJournal()
    const result = await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2)], mergeServerCart, loadServerCart: async () => cart([]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(result.failed[0].reason).toBe('merge_outcome_unknown')
    expect(journal.dump('u1')).not.toBeNull()
  })

  it('409 CART_UPDATE_CONFLICT: bounded retry reloads cart and retries SAME opId+payload; exhausts safely preserving journal', async () => {
    const mergeServerCart = vi.fn(async () => { throw conflict409('CART_UPDATE_CONFLICT') })
    const loadServerCart = vi.fn(async () => cart([]))
    const journal = memoryJournal()
    const result = await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2)], mergeServerCart, loadServerCart, loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(mergeServerCart.mock.calls.length).toBe(4) // initial + 3 retries
    expect(new Set(mergeServerCart.mock.calls.map((c) => c[1])).size).toBe(1)
    expect(loadServerCart.mock.calls.length).toBeGreaterThanOrEqual(3)
    expect(result.failed[0].reason).toBe('cart_update_conflict')
    expect(journal.dump('u1')).not.toBeNull()
  })

  it('409 CART_REVISION_INVALID: same bounded retry behavior as revision conflict', async () => {
    const mergeServerCart = vi.fn(async () => { throw conflict409('CART_REVISION_INVALID') })
    const journal = memoryJournal()
    const result = await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2)], mergeServerCart, loadServerCart: async () => cart([]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(mergeServerCart.mock.calls.length).toBe(4)
    expect(new Set(mergeServerCart.mock.calls.map((c) => c[1])).size).toBe(1)
    expect(result.failed[0].reason).toBe('cart_update_conflict')
  })

  it('409 CART_LINE_AMBIGUOUS: preserves affected config, does not guess, no auto new op ID', async () => {
    const mergeServerCart = vi.fn(async () => { throw conflict409('CART_LINE_AMBIGUOUS') })
    const journal = memoryJournal()
    const result = await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2, { selectedVariants: { size: 'M' } })], mergeServerCart, loadServerCart: async () => cart([]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(mergeServerCart).toHaveBeenCalledTimes(1)
    expect(result.failed[0].reason).toBe('cart_line_ambiguous')
    expect(result.failed[0].selectedVariants?.size).toBe('M')
    expect(journal.dump('u1').items[0].selectedVariants.size).toBe('M')
  })

  it('409 IDEMPOTENCY_KEY_REUSED: never generates replacement key, never changes payload, preserves journal/guest data', async () => {
    const mergeServerCart = vi.fn(async () => { throw conflict409('IDEMPOTENCY_KEY_REUSED') })
    const journal = memoryJournal()
    const result = await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2)], mergeServerCart, loadServerCart: async () => cart([]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(mergeServerCart).toHaveBeenCalledTimes(1)
    expect(result.failed[0].reason).toBe('idempotency_conflict')
    expect(journal.dump('u1').operationId).toBe(mergeServerCart.mock.calls[0][1])
  })

  it('other 409: inspected by code, no auto new operation ID, preserves journal', async () => {
    const mergeServerCart = vi.fn(async () => { throw conflict409('CART_LIMIT_REACHED') })
    const journal = memoryJournal()
    const result = await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2)], mergeServerCart, loadServerCart: async () => cart([]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(mergeServerCart).toHaveBeenCalledTimes(1)
    expect(result.failed[0].reason).toBe('CART_LIMIT_REACHED')
    expect(journal.dump('u1')).not.toBeNull()
  })

  it('400/401/403 are preserved as failures without inventing new merge keys; 503 keeps same key for safe retry', async () => {
    const journal401 = memoryJournal()
    await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2)], mergeServerCart: vi.fn(async () => { throw Object.assign(new Error('auth'), { status: 401, code: 'AUTHENTICATION_REQUIRED' }) }), loadServerCart: async () => cart([]), loadJournal: journal401.load, saveJournal: journal401.save, clearJournal: journal401.clear })
    expect(journal401.dump('u1').status).toBe('pending')

    const calls503 = []
    const journal503 = memoryJournal()
    await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2)], mergeServerCart: vi.fn(async (_i, op) => { calls503.push(op); throw Object.assign(new Error('unavailable'), { status: 503 }) }), loadServerCart: async () => cart([]), loadJournal: journal503.load, saveJournal: journal503.save, clearJournal: journal503.clear })
    await mergeGuestCartIntoServer({ uid: 'u1', guestItems: [guest('p1', 2)], mergeServerCart: vi.fn(async (_i, op) => { calls503.push(op); return { data: cart([serverItem('p1', 2)]), unmergedItems: [] } }), loadServerCart: async () => cart([serverItem('p1', 2)]), loadJournal: journal503.load, saveJournal: journal503.save, clearJournal: journal503.clear })
    expect(calls503[0]).toBe(calls503[1])
  })

  it('account isolation: journals are per UID and never cross-loaded', async () => {
    const journal = memoryJournal()
    const mergeServerCart = vi.fn(async () => { throw new Error('timeout') })
    await mergeGuestCartIntoServer({ uid: 'user-a', guestItems: [guest('p1', 1)], mergeServerCart, loadServerCart: async () => cart([]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(journal.dump('user-a')).not.toBeNull()
    expect(journal.dump('user-b')).toBeNull()
    await mergeGuestCartIntoServer({ uid: 'user-b', guestItems: [], mergeServerCart: vi.fn(), loadServerCart: async () => cart([]), loadJournal: journal.load, saveJournal: journal.save, clearJournal: journal.clear })
    expect(journal.dump('user-a')).not.toBeNull()
  })
})
