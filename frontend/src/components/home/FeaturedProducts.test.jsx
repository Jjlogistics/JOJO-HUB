import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import FeaturedProducts from './FeaturedProducts'
import { getBestSellers, getFeaturedProducts } from '../../data/products'
import { AppProvider } from '../../context/AppProvider'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'

function renderFeaturedProducts() {
  return render(
    <MemoryRouter>
      <AppProvider>
        <AuthProvider>
          <CurrencyProvider>
            <FeaturedProducts />
          </CurrencyProvider>
        </AuthProvider>
      </AppProvider>
    </MemoryRouter>,
  )
}

describe('FeaturedProducts', () => {
  it('links featured products to the featured sort', () => {
    renderFeaturedProducts()

    const viewAll = screen.getByRole('link', { name: /view featured products/i })
    expect(viewAll).toHaveAttribute('href', '/shop?sort=featured')
  })

  it('renders a card link for each featured product', () => {
    renderFeaturedProducts()

    getFeaturedProducts(8).forEach((product) => {
      const link = screen.getByRole('link', { name: new RegExp(product.name) })
      expect(link).toHaveAttribute('href', `/product/${product.slug}`)
    })
  })

  it('does not present best sellers because no verified sales data exists', () => {
    // The editorial featured section must not be a disguised best-seller
    // list: getBestSellers stays empty until verified sales data exists.
    expect(getBestSellers(8)).toEqual([])
  })
})