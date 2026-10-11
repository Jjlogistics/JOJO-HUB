import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import BestSellers from './BestSellers'
import { getBestSellers } from '../../data/products'
import { AppProvider } from '../../context/AppProvider'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'

function renderBestSellers() {
  return render(
    <MemoryRouter>
      <AppProvider>
        <AuthProvider>
          <CurrencyProvider>
            <BestSellers />
          </CurrencyProvider>
        </AuthProvider>
      </AppProvider>
    </MemoryRouter>,
  )
}

describe('BestSellers', () => {
  it('links featured products to the featured sort', () => {
    renderBestSellers()

    const viewAll = screen.getByRole('link', { name: /view featured products/i })
    expect(viewAll).toHaveAttribute('href', '/shop?sort=featured')
  })

  it('renders a card link for each best seller product', () => {
    renderBestSellers()

    getBestSellers(8).forEach((product) => {
      const link = screen.getByRole('link', { name: `View ${product.name}` })
      expect(link).toHaveAttribute('href', `/product/${product.slug}`)
    })
  })
})
