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
    renderShop('/shop?category=teddy-bear&subcategory=giant-bears')

    expect(
      screen.getByRole('link', { name: /Giant Teddy Bear/ }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /Classic Teddy Bear/ }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('Showing 1 of 1 products')).toBeInTheDocument()
  })

  it('excludes products without a subcategory when one is selected', () => {
    renderShop('/shop?category=teddy-bear&subcategory=giant-bears')

    expect(
      screen.getByRole('link', { name: /Giant Teddy Bear/ }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /Classic Teddy Bear/ }),
    ).not.toBeInTheDocument()
  })

  it('still lists products without a subcategory under the parent category', () => {
    renderShop('/shop?category=teddy-bear')

    expect(
      screen.getByRole('link', { name: /Giant Teddy Bear/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Classic Teddy Bear/ }),
    ).toBeInTheDocument()
  })

  it('ignores a subcategory that belongs to a different parent category', () => {
    renderShop('/shop?category=accessories&subcategory=tote-bags')

    expect(
      screen.getByRole('link', { name: /Gold Pendant Necklace/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Pearl Drop Earrings/ }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /Canvas Tote Bag/ }),
    ).not.toBeInTheDocument()
  })

  it('ignores an invalid subcategory value in the URL', () => {
    renderShop('/shop?category=accessories&subcategory=not-a-real-subcategory')

    expect(
      screen.getByRole('link', { name: /Gold Pendant Necklace/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Pearl Drop Earrings/ }),
    ).toBeInTheDocument()
  })

  it('shows the empty state for a defined subcategory with no products', () => {
    renderShop('/shop?category=accessories&subcategory=hair-accessories')

    expect(
      screen.getByRole('heading', { name: 'No products found' }),
    ).toBeInTheDocument()
  })

  it('offers only subcategories that contain products for the selected category', () => {
    renderShop('/shop?category=teddy-bear')

    expect(
      screen.getByRole('radio', { name: 'Classic Bears' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('radio', { name: 'Giant Bears' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('radio', { name: 'Mini Bears' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('radio', { name: 'Themed Bears' }),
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
    renderShop('/shop?category=teddy-bear')

    await user.click(screen.getByRole('radio', { name: 'Giant Bears' }))

    expect(
      screen.getByRole('link', { name: /Giant Teddy Bear/ }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /Classic Teddy Bear/ }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('Showing 1 of 1 products')).toBeInTheDocument()
  })
})