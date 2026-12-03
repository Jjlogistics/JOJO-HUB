import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, beforeEach, vi } from 'vitest'
import Cart from './Cart'
import { AuthProvider } from '../context/AuthProvider'
import { CurrencyProvider } from '../context/CurrencyProvider'
import { EMPTY_RATE_TABLE } from '../utils/currency'

const { updateCartQuantity, removeFromCart, addToWishlist, clearCartNotice } = vi.hoisted(() => ({
  updateCartQuantity: vi.fn(),
  removeFromCart: vi.fn(),
  addToWishlist: vi.fn(),
  clearCartNotice: vi.fn(),
}))

let mockCartItems = []
let mockCartCount = 0
let mockCartLoading = false
let mockCartError = null

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: null, isAuthenticated: false, loading: false }),
}))

vi.mock('../hooks/useAppState', () => ({
  useCart: () => ({
    cartItems: mockCartItems,
    cartCount: mockCartCount,
    cart: { items: mockCartItems, unavailableItems: [], itemCount: mockCartCount, subtotalKobo: null, revision: 0, currency: 'NGN' },
    cartLoading: mockCartLoading,
    cartError: mockCartError,
    cartNotice: null,
    isServerCart: false,
    updateCartQuantity,
    removeFromCart,
    refreshCart: vi.fn(),
    clearCartNotice,
  }),
  useWishlist: () => ({
    isWishlisted: vi.fn(() => false),
    addToWishlist,
  }),
}))

vi.mock('../services/orderService', () => ({
  getCheckoutPromotionPreview: vi.fn(),
}))

vi.mock('../components/cart/CartHeader', () => ({
  default: ({ cartCount }) => (
    <header data-testid="cart-header">
      <h1>Your Cart</h1>
      {cartCount > 0 && <p data-testid="cart-count">{cartCount} Cart items</p>}
    </header>
  ),
}))

vi.mock('../components/cart/CartEmptyState', () => ({
  default: () => (
    <section data-testid="cart-empty">
      <h2>Your cart is empty</h2>
      <p>Discover something special and add it to your cart.</p>
      <button data-testid="continue-shopping">Continue Shopping</button>
    </section>
  ),
}))

vi.mock('../components/cart/CartItem', () => ({
  default: ({ item, onQuantityChange, onRemove, onSaveToWishlist }) => {
    const itemTestId = `cart-item-${item.productSlug || item.slug}`
    return (
      <li data-testid={itemTestId} data-key={item.lineId || item.key}>
        <span data-testid="cart-item-name">{item.productName || 'Product'}</span>
        <span data-testid="cart-item-price">{item.unitPriceKobo != null ? item.unitPriceKobo / 100 : 'unavailable'}</span>
        <span data-testid="cart-item-quantity">{item.quantity}</span>
        {Object.entries(item.selectedVariants || {}).map(([name, value]) => {
          const variantTestId = `cart-item-variant-${name}`
          return <span key={name} data-testid={variantTestId}>{value}</span>
        })}
        {Object.entries(item.personalization || {}).map(([field, value]) => {
          const personalizationTestId = `cart-item-personalization-${field}`
          return <span key={field} data-testid={personalizationTestId}>{value}</span>
        })}
        <button data-testid="cart-item-remove" onClick={() => onRemove(item.lineId || item.key)}>Remove</button>
        <button data-testid="cart-item-decrease" onClick={() => item.quantity > 1 && onQuantityChange(item.lineId || item.key, item.quantity - 1)}>Decrease</button>
        <button data-testid="cart-item-increase" onClick={() => onQuantityChange(item.lineId || item.key, item.quantity + 1)}>Increase</button>
        <button data-testid="cart-item-wishlist" onClick={() => onSaveToWishlist(item.productId)}>Save to Wishlist</button>
      </li>
    )
  },
}))

vi.mock('../components/cart/CartSummary', () => ({
  default: ({ cartItems }) => (
    <aside data-testid="cart-summary">
      <h2>Order Summary</h2>
      <p data-testid="cart-subtotal">Subtotal</p>
      <p data-testid="cart-total">Total</p>
      <button data-testid="cart-proceed-checkout" disabled={cartItems.some((i) => i.purchasable === false)}>Proceed to Checkout</button>
    </aside>
  ),
}))

function renderCart({ cartItems = [], cartCount = 0, cartLoading = false, cartError = null } = {}) {
  mockCartItems = cartItems
  mockCartCount = cartCount
  mockCartLoading = cartLoading
  mockCartError = cartError
  return render(
    <MemoryRouter>
      <AuthProvider>
        <CurrencyProvider loadRates={async () => ({ ...EMPTY_RATE_TABLE })}>
          <Cart />
        </CurrencyProvider>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('Cart page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows empty cart state when no items', () => {
    renderCart({ cartItems: [], cartCount: 0 })
    expect(screen.getByTestId('cart-empty')).toBeInTheDocument()
    expect(screen.getByText('Your cart is empty')).toBeInTheDocument()
    expect(screen.getByTestId('continue-shopping')).toBeInTheDocument()
  })

  it('renders cart items with name, price, quantity, variants, and personalization', () => {
    const items = [{
      productId: 'prod-1',
      productSlug: 'test-product',
      productName: 'Test Product',
      image: '/test.svg',
      quantity: 2,
      unitPriceKobo: 100000,
      currency: 'NGN',
      purchasable: true,
      selectedVariants: { Size: 'Large' },
      personalization: { giftNote: 'Happy Birthday' },
      lineId: 'line-1',
      key: 'line-1',
    }]
    vi.mocked(updateCartQuantity).mockResolvedValue({ ok: true })
    vi.mocked(removeFromCart).mockResolvedValue({ ok: true })

    renderCart({ cartItems: items, cartCount: 2 })

    expect(screen.getByTestId('cart-item-test-product')).toBeInTheDocument()
    expect(screen.getByText('Test Product')).toBeInTheDocument()
    expect(screen.getByTestId('cart-item-variant-Size')).toHaveTextContent('Large')
    expect(screen.getByTestId('cart-item-personalization-giftNote')).toHaveTextContent('Happy Birthday')
    expect(screen.getByTestId('cart-item-quantity')).toHaveTextContent('2')
  })

  it('updates quantity when increase button is clicked', async () => {
    const user = userEvent.setup()
    vi.mocked(updateCartQuantity).mockResolvedValue({ ok: true })

    renderCart({
      cartItems: [{
        productId: 'prod-1', productSlug: 'test-product', productName: 'Test Product',
        quantity: 1, unitPriceKobo: 100000, currency: 'NGN',
        purchasable: true, selectedVariants: {}, personalization: {},
        lineId: 'line-1', key: 'line-1',
      }],
      cartCount: 1,
    })

    await user.click(screen.getByTestId('cart-item-increase'))
    expect(updateCartQuantity).toHaveBeenCalledWith('line-1', 2)
  })

  it('removes item when remove button is clicked', async () => {
    const user = userEvent.setup()
    vi.mocked(removeFromCart).mockResolvedValue({ ok: true })

    renderCart({
      cartItems: [{
        productId: 'prod-1', productSlug: 'test-product', productName: 'Test Product',
        quantity: 1, unitPriceKobo: 100000, currency: 'NGN',
        purchasable: true, selectedVariants: {}, personalization: {},
        lineId: 'line-1', key: 'line-1',
      }],
      cartCount: 1,
    })

    await user.click(screen.getByTestId('cart-item-remove'))
    expect(removeFromCart).toHaveBeenCalledWith('line-1')
  })

  it('saves item to wishlist when wishlist button is clicked', async () => {
    const user = userEvent.setup()
    vi.mocked(addToWishlist).mockResolvedValue()

    renderCart({
      cartItems: [{
        productId: 'prod-1', productSlug: 'test-product', productName: 'Test Product',
        quantity: 1, unitPriceKobo: 100000, currency: 'NGN',
        purchasable: true, selectedVariants: {}, personalization: {},
        lineId: 'line-1', key: 'line-1',
      }],
      cartCount: 1,
    })

    await user.click(screen.getByTestId('cart-item-wishlist'))
    expect(addToWishlist).toHaveBeenCalledWith('prod-1')
  })

  it('does not allow quantity below 1 when decrease is clicked', async () => {
    const user = userEvent.setup()
    vi.mocked(updateCartQuantity).mockResolvedValue({ ok: true })

    renderCart({
      cartItems: [{
        productId: 'prod-1', productSlug: 'test-product', productName: 'Test Product',
        quantity: 1, unitPriceKobo: 100000, currency: 'NGN',
        purchasable: true, selectedVariants: {}, personalization: {},
        lineId: 'line-1', key: 'line-1',
      }],
      cartCount: 1,
    })

    await user.click(screen.getByTestId('cart-item-decrease'))
    expect(updateCartQuantity).not.toHaveBeenCalled()
  })
})
