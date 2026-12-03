import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from './authContext'
import { AppProvider } from './AppProvider'
import { useCart } from '../hooks/useAppState'

vi.mock('../services/cartApiService', () => ({
  getCart: vi.fn(),
  addCartItem: vi.fn(),
  mergeCart: vi.fn(),
  updateCartItem: vi.fn(),
  removeCartItem: vi.fn(),
  clearCart: vi.fn(),
}))

import * as cartApi from '../services/cartApiService'

function serverItem(productId, quantity, { selectedVariants = {}, personalization = {}, lineId } = {}) {
  return {
    lineId: lineId || `line-${productId}-${JSON.stringify(selectedVariants)}-${JSON.stringify(personalization)}`,
    productId, slug: productId, name: productId, quantity, selectedVariants, personalization,
    unitPriceKobo: 10000, lineTotalKobo: 10000 * quantity, currency: 'NGN', purchasable: true, image: null,
  }
}
function cart(items, revision = 1) {
  const purchasable = items.filter((i) => i.purchasable !== false)
  return { userId: 'u1', revision, items, unavailableItems: [], itemCount: purchasable.reduce((s, i) => s + i.quantity, 0), subtotalKobo: purchasable.reduce((s, i) => s + (i.lineTotalKobo || 0), 0), currency: 'NGN' }
}
function Probe() {
  const { cartItems, cartCount, cartNotice, isServerCart, cartLoading } = useCart()
  return (
    <div>
      <output data-testid="server">{String(isServerCart)}</output>
      <output data-testid="loading">{String(cartLoading)}</output>
      <output data-testid="count">{cartCount}</output>
      <output data-testid="notice">{cartNotice ? cartNotice.type : ''}</output>
      <output data-testid="items">{JSON.stringify(cartItems.map((i) => ({ productId: i.productId, quantity: i.quantity, selectedVariants: i.selectedVariants || {}, personalization: i.personalization || {}, purchasable: i.purchasable })))}</output>
    </div>
  )
}
function renderAuthed(uid = 'u1') {
  return render(
    <AuthContext.Provider value={{ user: { uid, email: `${uid}@example.com` }, isAuthenticated: true, isEmailVerified: true, loading: false }}>
      <AppProvider><Probe /></AppProvider>
    </AuthContext.Provider>,
  )
}

function guestLine(productId, quantity, opts = {}) {
  return { productId, productSlug: productId, productName: productId, quantity, selectedVariants: opts.selectedVariants || {}, personalization: opts.personalization || {}, image: null }
}

describe('AppProvider authenticated guest merge (backend idempotent /api/cart/merge)', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
  })
  afterEach(() => cleanup())

  it('uses mergeCart (not additive addCartItem) and sends no client prices/UID', async () => {
    window.localStorage.setItem('jojohub.cart', JSON.stringify([guestLine('p1', 2)]))
    cartApi.getCart.mockResolvedValue(cart([]))
    cartApi.mergeCart.mockImplementation(async (items, operationId) => {
      expect(Array.isArray(items)).toBe(true)
      expect(items[0].unitPriceKobo).toBeUndefined()
      expect(items[0].uid).toBeUndefined()
      expect(typeof operationId).toBe('string')
      return { data: cart([serverItem('p1', 2)]), unmergedItems: [] }
    })
    renderAuthed()
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('2'))
    expect(cartApi.mergeCart).toHaveBeenCalledTimes(1)
    expect(cartApi.addCartItem).not.toHaveBeenCalled()
  })

  it('unknown network outcome retries with SAME Idempotency-Key (lost response/refresh)', async () => {
    window.localStorage.setItem('jojohub.cart', JSON.stringify([guestLine('p1', 2)]))
    cartApi.getCart.mockResolvedValue(cart([serverItem('p1', 3)]))
    const keys = []
    cartApi.mergeCart.mockImplementation(async (_items, operationId) => {
      keys.push(operationId)
      if (keys.length === 1) throw new Error('Network interrupted')
      return { data: cart([serverItem('p1', 5)]), unmergedItems: [] } // backend replay/commit
    })

    renderAuthed()
    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('false'))
    expect(keys).toHaveLength(1)
    expect(window.localStorage.getItem('jojohub.cart')).not.toBe(JSON.stringify([])) // preserved for retry
    cleanup()

    renderAuthed()
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('5'))
    expect(keys).toHaveLength(2)
    expect(keys[0]).toBe(keys[1])
    expect(cartApi.addCartItem).not.toHaveBeenCalled()
  })

  it('successful replay does not duplicate quantities and clears resolved guest cart', async () => {
    window.localStorage.setItem('jojohub.cart', JSON.stringify([guestLine('p1', 2)]))
    cartApi.getCart.mockResolvedValue(cart([serverItem('p1', 3)]))
    cartApi.mergeCart.mockResolvedValue({ data: cart([serverItem('p1', 5)]), unmergedItems: [] })
    renderAuthed()
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('5'))
    expect(window.localStorage.getItem('jojohub.cart')).toBe(JSON.stringify([]))
  })

  it('partial merge preserves unmerged guest items and uses merge endpoint', async () => {
    window.localStorage.setItem('jojohub.cart', JSON.stringify([guestLine('p1', 2), guestLine('p2', 1)]))
    cartApi.getCart.mockResolvedValue(cart([]))
    cartApi.mergeCart.mockResolvedValue({
      data: cart([serverItem('p1', 2)]),
      unmergedItems: [{ productId: 'p2', quantity: 1, reasonCode: 'CART_LIMIT_REACHED', message: 'limit' }],
    })
    renderAuthed()
    await waitFor(() => expect(screen.getByTestId('notice').textContent).toBe('merge-partial'))
    const remaining = JSON.parse(window.localStorage.getItem('jojohub.cart') || '[]')
    expect(remaining.some((i) => i.productId === 'p2')).toBe(true)
    expect(cartApi.addCartItem).not.toHaveBeenCalled()
  })

  it('idempotency conflict (same key, different payload context) is handled safely without bypass', async () => {
    window.localStorage.setItem('jojohub.cart', JSON.stringify([guestLine('p1', 2)]))
    cartApi.getCart.mockResolvedValue(cart([serverItem('p1', 3)]))
    cartApi.mergeCart.mockRejectedValue(Object.assign(new Error('conflict'), { status: 409, code: 'IDEMPOTENCY_KEY_REUSED' }))
    renderAuthed()
    await waitFor(() => expect(screen.getByTestId('notice').textContent).toBe('merge-partial'))
    expect(JSON.parse(window.localStorage.getItem('jojohub.cart') || '[]').some((i) => i.productId === 'p1')).toBe(true)
  })

  it('account isolation: pending merge for user A cannot affect user B', async () => {
    window.localStorage.setItem('jojohub.cart', JSON.stringify([guestLine('p1', 2)]))
    const serverByUser = {
      'user-a': cart([serverItem('p1', 3, { lineId: 'a' })]),
      'user-b': cart([serverItem('p9', 4, { lineId: 'b' })]),
    }
    let resolveA
    cartApi.getCart.mockImplementation(async () => structuredClone(serverByUser['user-b']))
    cartApi.mergeCart.mockImplementation(() => new Promise((resolve) => { resolveA = resolve }))
    const authA = { user: { uid: 'user-a', email: 'a@example.com' }, isAuthenticated: true, isEmailVerified: true, loading: false }
    const authB = { user: { uid: 'user-b', email: 'b@example.com' }, isAuthenticated: true, isEmailVerified: true, loading: false }
    const { rerender } = render(<AuthContext.Provider value={authA}><AppProvider><Probe /></AppProvider></AuthContext.Provider>)
    await waitFor(() => expect(cartApi.mergeCart).toHaveBeenCalled())
    rerender(<AuthContext.Provider value={authB}><AppProvider><Probe /></AppProvider></AuthContext.Provider>)
    resolveA({ data: structuredClone(serverByUser['user-a']), unmergedItems: [] })
    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('false'))
    expect(JSON.parse(screen.getByTestId('items').textContent).some((i) => i.productId === 'p9')).toBe(true)
    expect(JSON.parse(screen.getByTestId('items').textContent).some((i) => i.productId === 'p1')).toBe(false)
  })

  it('logout preserves the server cart and authenticated users use it regardless of email verification', async () => {
    window.localStorage.setItem('jojohub.cart', JSON.stringify([guestLine('p1', 2)]))
    cartApi.getCart.mockResolvedValue(cart([serverItem('p1', 3)]))
    cartApi.mergeCart.mockResolvedValue({ data: cart([serverItem('p1', 5)]), unmergedItems: [] })
    const authed = { user: { uid: 'u1', email: 'u1@example.com' }, isAuthenticated: true, isEmailVerified: true, loading: false }
    const signedOut = { user: null, isAuthenticated: false, isEmailVerified: false, loading: false }
    const unverified = { user: { uid: 'u1', email: 'u1@example.com' }, isAuthenticated: true, isEmailVerified: false, loading: false }
    const { rerender } = render(<AuthContext.Provider value={authed}><AppProvider><Probe /></AppProvider></AuthContext.Provider>)
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('5'))
    rerender(<AuthContext.Provider value={signedOut}><AppProvider><Probe /></AppProvider></AuthContext.Provider>)
    await waitFor(() => expect(screen.getByTestId('server').textContent).toBe('false'))
    expect(cartApi.clearCart).not.toHaveBeenCalled()
    rerender(<AuthContext.Provider value={unverified}><AppProvider><Probe /></AppProvider></AuthContext.Provider>)
    await waitFor(() => expect(screen.getByTestId('server').textContent).toBe('true'))
  })
})
