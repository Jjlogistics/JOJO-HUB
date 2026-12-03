import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ProductPurchase from './ProductPurchase'

function renderPurchase(canAddToCart, canBuyNow = false) {
  const onAddToCart = vi.fn()
  const onBuyNow = vi.fn()
  const onQuantityChange = vi.fn()
  render(
    <ProductPurchase
      product={{ id: 'sample' }}
      quantity={1}
      onQuantityChange={onQuantityChange}
      onAddToCart={onAddToCart}
      onBuyNow={onBuyNow}
      isWishlisted={false}
      onWishlistToggle={vi.fn()}
      canAddToCart={canAddToCart}
      canBuyNow={canBuyNow}
    />,
  )
  return { onAddToCart, onBuyNow, onQuantityChange }
}

describe('ProductPurchase pricing gate', () => {
  it('disables cart addition when no verified or sample price is available', () => {
    const { onAddToCart } = renderPurchase(false)
    const button = screen.getByRole('button', { name: 'Price unavailable' })

    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(onAddToCart).not.toHaveBeenCalled()
  })

  it('keeps development cart browsing available when a sample price exists', () => {
    const { onAddToCart } = renderPurchase(true)
    const button = screen.getByRole('button', { name: 'Add to Cart' })

    expect(button).toBeEnabled()
    fireEvent.click(button)
    expect(onAddToCart).toHaveBeenCalledOnce()
  })

  it('offers separate Add to Cart and gated Buy Now actions', () => {
    const { onAddToCart, onBuyNow } = renderPurchase(true)

    expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Buy Now' })).toBeDisabled()
    expect(screen.getByText(/verified pricing, stock, and order eligibility/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Buy Now' }))
    expect(onAddToCart).not.toHaveBeenCalled()
    expect(onBuyNow).not.toHaveBeenCalled()
  })

  it('fires Buy Now only when the trusted purchase gate permits it', () => {
    const { onBuyNow } = renderPurchase(true, true)
    fireEvent.click(screen.getByRole('button', { name: 'Buy Now' }))
    expect(onBuyNow).toHaveBeenCalledOnce()
  })

  it('passes quantity edits to the product purchase flow', () => {
    const { onQuantityChange } = renderPurchase(true)
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }))
    expect(onQuantityChange).toHaveBeenCalledWith(2)
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Quantity' }), {
      target: { value: '5' },
    })
    expect(onQuantityChange).toHaveBeenLastCalledWith(5)
  })
})
