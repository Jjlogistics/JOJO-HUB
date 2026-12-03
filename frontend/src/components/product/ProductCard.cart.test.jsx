import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ProductCard from './ProductCard'
import { products } from '../../data/products'
import { AppProvider } from '../../context/AppProvider'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { EMPTY_RATE_TABLE } from '../../utils/currency'

function renderCard(product, addToCartMock, loadRates) {
  return render(
    <MemoryRouter>
      <AppProvider>
        <AuthProvider>
          <CurrencyProvider loadRates={loadRates}>
            <ProductCard product={product} addToCart={addToCartMock} />
          </CurrencyProvider>
        </AuthProvider>
      </AppProvider>
    </MemoryRouter>,
  )
}

describe('ProductCard add to cart', () => {
  const testLoadRates = async () => ({ ...EMPTY_RATE_TABLE })

  beforeEach(() => {
    window.localStorage.clear()
  })

  it('shows add to cart button when product has a price and is in stock', () => {
    const product = products[0]
    const addToCartMock = vi.fn().mockResolvedValue({ ok: true })
    renderCard(product, addToCartMock, testLoadRates)

    const addButton = screen.getByRole('button', { name: `Add ${product.name} to Cart` })
    expect(addButton).toBeInTheDocument()
    expect(addButton).not.toBeDisabled()
  })

  it('calls addToCart with product details when clicked', async () => {
    const user = userEvent.setup()
    const product = products[0]
    const addToCartMock = vi.fn().mockResolvedValue({ ok: true })
    renderCard(product, addToCartMock, testLoadRates)

    await user.click(screen.getByRole('button', { name: `Add ${product.name} to Cart` }))

    expect(addToCartMock).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: product.id,
        productSlug: product.slug,
        productName: product.name,
        quantity: 1,
        selectedVariants: {},
        personalization: {},
      }),
    )
  })

  it('does not show add to cart button when addToCart is not provided', () => {
    const product = products[0]
    renderCard(product, null, testLoadRates)

    expect(screen.queryByRole('button', { name: `Add ${product.name} to Cart` })).not.toBeInTheDocument()
  })

  it('shows wishlist button outside product link', () => {
    const product = products[0]
    const addToCartMock = vi.fn()
    renderCard(product, addToCartMock, testLoadRates)

    const wishlistButton = screen.getByRole('button', {
      name: `Add ${product.name} to wishlist`,
    })
    expect(wishlistButton.closest('a')).toBeNull()
  })
})
