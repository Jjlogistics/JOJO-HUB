import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { describe, expect, it } from 'vitest'
import Shop from './Shop'
import { AppProvider } from '../context/AppProvider'
import { AuthProvider } from '../context/AuthProvider'
import { CurrencyProvider } from '../context/CurrencyProvider'

function renderShop(url) {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
        <AppProvider>
          <AuthProvider>
            <CurrencyProvider>
              <Shop />
            </CurrencyProvider>
          </AuthProvider>
        </AppProvider>
      </MemoryRouter>
    </HelmetProvider>,
  )
}

describe('Shop subcategory filtering', () => {
  it('shows only products in the selected subcategory', () => {
    renderShop('/shop?category=flower&subcategory=fresh-bouquets')

    expect(
      screen.getByRole('link', { name: 'View Classic Rose Bouquet' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'View Preserved Flower Box' }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('Showing 1 of 1 products')).toBeInTheDocument()
  })

  it('excludes products without a subcategory when one is selected', () => {
    renderShop('/shop?category=teddy-bear&subcategory=giant-bears')

    expect(
      screen.getByRole('link', { name: 'View Giant Teddy Bear' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'View Personalized Teddy Bear' }),
    ).not.toBeInTheDocument()
  })

  it('still lists products without a subcategory under the parent category', () => {
    renderShop('/shop?category=teddy-bear')

    expect(
      screen.getByRole('link', { name: 'View Giant Teddy Bear' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'View Personalized Teddy Bear' }),
    ).toBeInTheDocument()
  })

  it('ignores a subcategory that belongs to a different parent category', () => {
    renderShop('/shop?category=flower&subcategory=sneakers')

    expect(
      screen.getByRole('link', { name: 'View Classic Rose Bouquet' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'View Preserved Flower Box' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'View Classic White Sneakers' }),
    ).not.toBeInTheDocument()
  })

  it('ignores an invalid subcategory value in the URL', () => {
    renderShop('/shop?category=flower&subcategory=not-a-real-subcategory')

    expect(
      screen.getByRole('link', { name: 'View Classic Rose Bouquet' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'View Preserved Flower Box' }),
    ).toBeInTheDocument()
  })

  it('shows the empty state for a defined subcategory with no products', () => {
    renderShop('/shop?category=flower&subcategory=single-stems')

    expect(
      screen.getByRole('heading', { name: 'No products found' }),
    ).toBeInTheDocument()
  })

  it('offers only subcategories that contain products for the selected category', () => {
    renderShop('/shop?category=flower')

    expect(
      screen.getByRole('radio', { name: 'Fresh Bouquets' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('radio', { name: 'Preserved Flowers' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('radio', { name: 'Single Stems' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('radio', { name: 'Flower Boxes' }),
    ).not.toBeInTheDocument()
  })

  it('hides the subcategory section for categories with no products', () => {
    renderShop('/shop?category=adult-toys')

    expect(
      screen.queryByRole('radio', { name: 'Vibrators' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'No products found' }),
    ).toBeInTheDocument()
  })

  it('filters the grid when a subcategory is selected from the filters', async () => {
    const user = userEvent.setup()
    renderShop('/shop?category=flower')

    await user.click(screen.getByRole('radio', { name: 'Preserved Flowers' }))

    expect(
      screen.getByRole('link', { name: 'View Preserved Flower Box' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'View Classic Rose Bouquet' }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('Showing 1 of 1 products')).toBeInTheDocument()
  })
})
