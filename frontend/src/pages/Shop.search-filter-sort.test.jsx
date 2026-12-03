import { render, screen, waitFor } from '@testing-library/react'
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

describe('Shop search', () => {
  it('filters products by name when search is entered', () => {
    renderShop('/shop?search=teddy')

    expect(screen.getByRole('link', { name: /Classic Teddy Bear/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Giant Teddy Bear/ })).toBeInTheDocument()
  })

  it('filters products by description when search matches description text', () => {
    renderShop('/shop?search=minimalist')

    expect(screen.getByRole('link', { name: /Gold Pendant Necklace/ })).toBeInTheDocument()
  })

  it('shows no products found when search matches nothing', () => {
    renderShop('/shop?search=nonexistentproductxyz')

    expect(screen.getByRole('heading', { name: 'No products found' })).toBeInTheDocument()
  })

  it('handles special characters in search safely', () => {
    renderShop('/shop?search=gold%26silver')

    expect(screen.getByRole('heading', { name: 'No products found' })).toBeInTheDocument()
  })

  it('resets to page 1 when search changes', async () => {
    const user = userEvent.setup()
    renderShop('/shop')

    const searchInput = screen.getByRole('searchbox', { name: /search/i })
    await user.type(searchInput, 'teddy')

    await waitFor(() =>
      expect(screen.getByRole('link', { name: /Classic Teddy Bear/ })).toBeInTheDocument(),
    )
    expect(screen.getByText('Showing 2 of 2 products')).toBeInTheDocument()
  })
})

describe('Shop filtering', () => {
  it('applies category filter', () => {
    renderShop('/shop?category=accessories')

    expect(screen.getByRole('link', { name: /Gold Pendant Necklace/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Pearl Drop Earrings/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Classic Teddy Bear/ })).not.toBeInTheDocument()
  })

  it('applies price range filter', () => {
    renderShop('/shop?minPrice=30&maxPrice=60')

    expect(screen.getByRole('link', { name: /Pearl Drop Earrings/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Gold Pendant Necklace/ })).not.toBeInTheDocument()
  })

  it('applies availability filter', () => {
    renderShop('/shop?availability=in-stock')

    expect(screen.getByRole('link', { name: /Gold Pendant Necklace/ })).toBeInTheDocument()
  })

  it('combines category and price filters', () => {
    renderShop('/shop?category=accessories&minPrice=70&maxPrice=100')

    expect(screen.getByRole('link', { name: /Gold Pendant Necklace/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Pearl Drop Earrings/ })).not.toBeInTheDocument()
  })
})

describe('Shop sorting', () => {
  it('offers only the functional sort options', () => {
    renderShop('/shop')

    const sortSelect = screen.getByRole('combobox', { name: /sort by/i })
    const optionLabels = Array.from(sortSelect.options).map((option) => option.textContent)
    expect(optionLabels).toEqual([
      'Featured',
      'Price: low to high',
      'Price: high to low',
    ])
    // Non-functional sorts must not be presented.
    expect(optionLabels).not.toContain('Catalog order')
  })

  it('sorts by price ascending (cheapest first)', () => {
    renderShop('/shop?sort=price-asc')

    const links = screen.getAllByRole('link', { name: /View / })
    expect(links[0].textContent).toMatch(/Personalized Ceramic Mug/)
  })

  it('sorts by price descending (most expensive first)', () => {
    renderShop('/shop?sort=price-desc')

    const links = screen.getAllByRole('link', { name: /View / })
    expect(links[0].textContent).toMatch(/Giant Teddy Bear/)
  })

  it('falls back to featured order for the retired newest sort', () => {
    renderShop('/shop?sort=newest')

    // "newest" is no longer a functional option; the URL falls back to
    // the editorial featured order instead of presenting a fake sort.
    expect(screen.getByRole('link', { name: /Gold Pendant Necklace/ })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Catalog order' })).not.toBeInTheDocument()
  })

  it('defaults to featured sort when invalid sort is provided', () => {
    renderShop('/shop?sort=invalid-sort')

    expect(screen.getByRole('link', { name: /Gold Pendant Necklace/ })).toBeInTheDocument()
  })
})
