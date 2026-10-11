import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ProductPurchase from './ProductPurchase'

function renderPurchase(canAddToCart) {
  const onAddToCart = vi.fn()
  render(
    <ProductPurchase
      product={{ id: 'sample' }}
      quantity={1}
      onQuantityChange={vi.fn()}
      onAddToCart={onAddToCart}
      isWishlisted={false}
      onWishlistToggle={vi.fn()}
      canAddToCart={canAddToCart}
    />,
  )
  return onAddToCart
}

describe('ProductPurchase pricing gate', () => {
  it('disables cart addition when no verified or sample price is available', () => {
    const onAddToCart = renderPurchase(false)
    const button = screen.getByRole('button', { name: 'Price unavailable' })

    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(onAddToCart).not.toHaveBeenCalled()
  })

  it('keeps development cart browsing available when a sample price exists', () => {
    const onAddToCart = renderPurchase(true)
    const button = screen.getByRole('button', { name: 'Add to Cart' })

    expect(button).toBeEnabled()
    fireEvent.click(button)
    expect(onAddToCart).toHaveBeenCalledOnce()
  })
})
