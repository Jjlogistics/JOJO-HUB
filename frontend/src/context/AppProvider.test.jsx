import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppProvider } from './AppProvider'
import { useCart } from '../hooks/useAppState'

function CartProbe() {
  const { cartItems, addToCart } = useCart()
  return (
    <div>
      <output data-testid="cart-lines">
        {JSON.stringify(cartItems.map(({ productId, quantity, selectedVariants }) => ({
          productId,
          quantity,
          selectedVariants,
        })))}
      </output>
      <button
        type="button"
        onClick={() => addToCart({
          productId: 'product-1',
          productSlug: 'product-one',
          quantity: 2,
          selectedVariants: { Size: 'Large' },
        })}
      >
        Add large
      </button>
      <button
        type="button"
        onClick={() => addToCart({
          productId: 'product-1',
          productSlug: 'product-one',
          quantity: 1,
          selectedVariants: { Size: 'Small' },
        })}
      >
        Add small
      </button>
    </div>
  )
}

describe('AppProvider cart line merging', () => {
  beforeEach(() => {
    window.localStorage.removeItem('jojohub.cart')
  })

  it('merges matching product variants and keeps different variants separate', () => {
    render(
      <AppProvider>
        <CartProbe />
      </AppProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Add large' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add large' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add small' }))

    expect(JSON.parse(screen.getByTestId('cart-lines').textContent)).toEqual([
      {
        productId: 'product-1',
        quantity: 4,
        selectedVariants: { Size: 'Large' },
      },
      {
        productId: 'product-1',
        quantity: 1,
        selectedVariants: { Size: 'Small' },
      },
    ])
  })
})
