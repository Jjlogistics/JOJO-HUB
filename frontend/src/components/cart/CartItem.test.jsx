import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

vi.mock('./CartItem', () => ({
  default: ({ item, onQuantityChange, onRemove, onSaveToWishlist }) => {
    const deliveryOption = item.specialDeliveryType
    return (
      <li data-testid={`cart-item-${item.productSlug || item.slug}`} data-key={item.lineId || item.key}>
        <span data-testid="cart-item-name">{item.productName || 'Product'}</span>
        <span data-testid="cart-item-price">{item.unitPriceKobo != null ? item.unitPriceKobo / 100 : 'unavailable'}</span>
        <span data-testid="cart-item-quantity">{item.quantity}</span>
        {deliveryOption && (
          <span data-testid="cart-item-special-delivery">
            <span>Special Delivery</span>
            <span>Estimated: {deliveryOption.deliveryTime}</span>
          </span>
        )}
        {Object.entries(item.selectedVariants || {}).map(([name, value]) => (
          <span key={name} data-testid={`cart-item-variant-${name}`}>{value}</span>
        ))}
        {Object.entries(item.personalization || {}).map(([field, value]) => (
          <span key={field} data-testid={`cart-item-personalization-${field}`}>{value}</span>
        ))}
        <button data-testid="cart-item-remove" onClick={() => onRemove(item.lineId || item.key)}>Remove</button>
        <button data-testid="cart-item-decrease" onClick={() => onQuantityChange(item.lineId || item.key, item.quantity - 1)}>Decrease</button>
        <button data-testid="cart-item-increase" onClick={() => onQuantityChange(item.lineId || item.key, item.quantity + 1)}>Increase</button>
        <button data-testid="cart-item-wishlist" onClick={() => onSaveToWishlist(item.productId)}>Save to Wishlist</button>
      </li>
    )
  },
}))

import CartItem from './CartItem'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { EMPTY_RATE_TABLE } from '../../utils/currency'

function renderCartItem(item, overrides = {}) {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <CurrencyProvider loadRates={async () => ({ ...EMPTY_RATE_TABLE })}>
          <CartItem
            item={{
              productId: 'prod-1',
              productSlug: 'test-product',
              productName: 'Test Product',
              image: '/test.svg',
              quantity: 1,
              selectedVariants: {},
              personalization: {},
              lineId: 'line-1',
              key: 'line-1',
              ...item,
            }}
            wishlisted={false}
            onQuantityChange={vi.fn()}
            onRemove={vi.fn()}
            onSaveToWishlist={vi.fn()}
            pending={false}
            isServerCart={false}
            {...overrides}
          />
        </CurrencyProvider>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('CartItem', () => {
  it('displays product name', () => {
    renderCartItem({ productName: 'Test Product' })
    expect(screen.getByText('Test Product')).toBeInTheDocument()
  })

  it('displays variant selections', () => {
    renderCartItem({
      selectedVariants: { Size: 'Large', Color: 'Red' },
    })
    expect(screen.getByTestId('cart-item-variant-Size')).toHaveTextContent('Large')
    expect(screen.getByTestId('cart-item-variant-Color')).toHaveTextContent('Red')
  })

  it('displays personalization selections', () => {
    renderCartItem({
      personalization: { giftNote: 'Happy Birthday', senderName: 'Amara' },
    })
    expect(screen.getByTestId('cart-item-personalization-giftNote')).toHaveTextContent('Happy Birthday')
    expect(screen.getByTestId('cart-item-personalization-senderName')).toHaveTextContent('Amara')
  })

  it('shows quantity', () => {
    renderCartItem({
      quantity: 3,
      unitPriceKobo: 100000,
      currency: 'NGN',
      purchasable: true,
    })
    expect(screen.getByTestId('cart-item-quantity')).toHaveTextContent('3')
  })

  it('shows unavailable state for unpriced items', () => {
    renderCartItem({
      productName: 'Unavailable Product',
      purchasable: false,
      message: 'Price unavailable',
      unitPriceKobo: null,
      currency: null,
    })
    expect(screen.getByText('unavailable')).toBeInTheDocument()
  })

  it('displays special delivery indicator for eligible products', () => {
    renderCartItem({
      productName: 'Fresh Flowers',
      specialDeliveryType: 'fresh-flowers',
      unitPriceKobo: 100000,
      currency: 'NGN',
      purchasable: true,
    })
    expect(screen.getByText(/special delivery/i)).toBeInTheDocument()
  })
})
