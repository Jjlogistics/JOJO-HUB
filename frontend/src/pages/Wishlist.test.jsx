import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { beforeEach, describe, expect, it } from 'vitest'
import Wishlist from './Wishlist'
import { AppProvider } from '../context/AppProvider'
import { AuthProvider } from '../context/AuthProvider'
import { CurrencyProvider } from '../context/CurrencyProvider'
import { products } from '../data/products'

const WISHLIST_STORAGE_KEY = 'jojohub.wishlist'

function renderWishlist() {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/wishlist']}>
        <AppProvider>
          <AuthProvider>
            <CurrencyProvider>
              <Wishlist />
            </CurrencyProvider>
          </AuthProvider>
        </AppProvider>
      </MemoryRouter>
    </HelmetProvider>,
  )
}

function seedWishlist(ids) {
  window.localStorage.setItem(
    WISHLIST_STORAGE_KEY,
    JSON.stringify(ids),
  )
}

describe('Wishlist page', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('shows the empty state when the wishlist is empty', () => {
    renderWishlist()

    expect(
      screen.getByRole('heading', { name: 'Your Wishlist Is Empty' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Continue Shopping' }),
    ).toHaveAttribute('href', '/shop')
  })

  it('displays saved products and links to their detail pages', () => {
    const saved = products.slice(0, 2)
    seedWishlist(saved.map((product) => product.id))
    renderWishlist()

    saved.forEach((product) => {
      const link = screen.getByRole('link', { name: new RegExp(product.name) })
      expect(link).toHaveAttribute('href', `/product/${product.slug}`)
    })

    const unsaved = products.find((product) => !saved.includes(product))
    expect(
      screen.queryByRole('link', { name: new RegExp(unsaved.name) }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('2 saved items')).toBeInTheDocument()
  })

  it('removes an item from the wishlist', async () => {
    const user = userEvent.setup()
    const saved = products[0]
    seedWishlist([saved.id])
    renderWishlist()

    await user.click(
      screen.getByRole('button', {
        name: `Remove ${saved.name} from wishlist`,
      }),
    )

    expect(
      screen.queryByRole('link', { name: new RegExp(saved.name) }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Your Wishlist Is Empty' }),
    ).toBeInTheDocument()
    expect(
      JSON.parse(window.localStorage.getItem(WISHLIST_STORAGE_KEY)),
    ).toEqual([])
  })

  it('ignores saved ids that do not match any product', () => {
    seedWishlist(['not-a-real-product'])
    renderWishlist()

    expect(
      screen.getByRole('heading', { name: 'Your Wishlist Is Empty' }),
    ).toBeInTheDocument()
  })
})
