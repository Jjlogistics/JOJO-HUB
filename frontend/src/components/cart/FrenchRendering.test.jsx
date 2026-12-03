import { render, screen } from '@testing-library/react'
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import i18n from '../../i18n'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import CartItem from './CartItem'
import CartItemQuantity from './CartItemQuantity'
import RelatedProducts from '../product/RelatedProducts'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { AuthProvider } from '../../context/AuthProvider'
import { EMPTY_RATE_TABLE } from '../../utils/currency'

vi.mock('../../hooks/useAppState', () => ({
  useCart: () => ({ addToCart: vi.fn(), updateCartQuantity: vi.fn(), removeFromCart: vi.fn() }),
  useWishlist: () => ({ isWishlisted: () => false, toggleWishlist: vi.fn(), addToWishlist: vi.fn() }),
}))

vi.mock('../../utils/cartPricing', () => ({
  resolveCartLinePrice: () => ({ price: 20000, currency: 'NGN', available: true }),
}))

vi.mock('../../data/products', () => ({
  getProductBySlug: () => ({ id: 'verified-item', slug: 'test-product', name: 'Test Product' }),
}))

vi.mock('../../data/specialDelivery', () => ({
  getSpecialDeliveryOptionBySlug: () => ({ deliveryTime: 'Same day / Next day' }),
}))

function renderWithProviders(ui, locale = 'en') {
  i18n.changeLanguage(locale)
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <AuthProvider>
          <CurrencyProvider loadRates={async () => ({ ...EMPTY_RATE_TABLE })}>
            {ui}
          </CurrencyProvider>
        </AuthProvider>
      </MemoryRouter>
    </HelmetProvider>,
  )
}

describe('Cart French localization regression', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    i18n.changeLanguage('en')
  })

  it('renders cart item labels in French', () => {
    renderWithProviders(
      <CartItem
        item={{
          key: 'line-1',
          productId: 'verified-item',
          productSlug: 'test-product',
          productName: 'Test Product',
          quantity: 1,
          selectedVariants: {},
          personalization: {},
          image: '/products/test.svg',
        }}
        wishlisted={false}
        onQuantityChange={vi.fn()}
        onRemove={vi.fn()}
        onSaveToWishlist={vi.fn()}
      />,
      'fr',
    )
    expect(screen.getByLabelText('Quantité pour Test Product')).toBeInTheDocument()
    expect(screen.getByLabelText('Supprimer Test Product du panier')).toBeInTheDocument()
    expect(screen.getByText('Supprimer')).toBeInTheDocument()
  })

  it('renders cart item labels in English', () => {
    renderWithProviders(
      <CartItem
        item={{
          key: 'line-1',
          productId: 'verified-item',
          productSlug: 'test-product',
          productName: 'Test Product',
          quantity: 1,
          selectedVariants: {},
          personalization: {},
          image: '/products/test.svg',
        }}
        wishlisted={false}
        onQuantityChange={vi.fn()}
        onRemove={vi.fn()}
        onSaveToWishlist={vi.fn()}
      />,
      'en',
    )
    expect(screen.getByLabelText('Quantity for Test Product')).toBeInTheDocument()
    expect(screen.getByLabelText('Remove Test Product from cart')).toBeInTheDocument()
    expect(screen.getByText('Remove')).toBeInTheDocument()
  })

  it('renders cart quantity controls in French', () => {
    renderWithProviders(
      <CartItemQuantity
        quantity={1}
        productName="Test Product"
        onQuantityChange={vi.fn()}
      />,
      'fr',
    )
    expect(screen.getByRole('group', { name: 'Quantité pour Test Product' })).toBeInTheDocument()
    expect(screen.getByLabelText('Diminuer la quantité pour Test Product')).toBeInTheDocument()
    expect(screen.getByLabelText('Augmenter la quantité pour Test Product')).toBeInTheDocument()
    expect(screen.getByLabelText('Quantité')).toBeInTheDocument()
  })

  it('renders cart quantity controls in English', () => {
    renderWithProviders(
      <CartItemQuantity
        quantity={1}
        productName="Test Product"
        onQuantityChange={vi.fn()}
      />,
      'en',
    )
    expect(screen.getByRole('group', { name: 'Quantity for Test Product' })).toBeInTheDocument()
    expect(screen.getByLabelText('Decrease quantity for Test Product')).toBeInTheDocument()
    expect(screen.getByLabelText('Increase quantity for Test Product')).toBeInTheDocument()
    expect(screen.getByLabelText('Quantity')).toBeInTheDocument()
  })

  it('renders related products heading in French', () => {
    renderWithProviders(
      <RelatedProducts
        products={[
          { id: 'p1', slug: 'p-one', name: 'Product One', categorySlug: 'accessories', image: '/products/p1.svg' },
        ]}
      />,
      'fr',
    )
    expect(screen.getByText('Produits connexes')).toBeInTheDocument()
  })

  it('renders related products heading in English', () => {
    renderWithProviders(
      <RelatedProducts
        products={[
          { id: 'p1', slug: 'p-one', name: 'Product One', categorySlug: 'accessories', image: '/products/p1.svg' },
        ]}
      />,
      'en',
    )
    expect(screen.getByText('Related products')).toBeInTheDocument()
  })
})
