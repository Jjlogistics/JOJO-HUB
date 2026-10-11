import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import ProductCard from './ProductCard'
import { products } from '../../data/products'
import { AppProvider } from '../../context/AppProvider'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { useWishlist } from '../../hooks/useAppState'

const WISHLIST_STORAGE_KEY = 'jojohub.wishlist'

function WishlistProbe({ productId }) {
  const { isWishlisted } = useWishlist()
  return (
    <div data-testid="wishlist-probe">{String(isWishlisted(productId))}</div>
  )
}

function renderCard(product) {
  return render(
    <MemoryRouter>
      <AppProvider>
        <AuthProvider>
          <CurrencyProvider>
            <ProductCard product={product} />
            <WishlistProbe productId={product.id} />
          </CurrencyProvider>
        </AuthProvider>
      </AppProvider>
    </MemoryRouter>,
  )
}

function getWishlistStorage() {
  return JSON.parse(
    window.localStorage.getItem(WISHLIST_STORAGE_KEY) || '[]',
  )
}

describe('ProductCard social proof', () => {
  it('shows the development sample amount in its original currency', () => {
    const product = products[0]
    renderCard(product)

    expect(screen.getByText('$49.99')).toBeInTheDocument()
    expect(product.samplePrice).toEqual({ amount: 49.99, currency: 'USD' })
  })

  it('does not show unverified ratings, review counts, sale prices, or badges', () => {
    const product = products[0]
    renderCard(product)

    expect(screen.queryByText(/out of 5/)).not.toBeInTheDocument()
    expect(screen.queryByText('reviews')).not.toBeInTheDocument()
    expect(document.querySelector('.product-compare-price')).toBeNull()
    expect(document.querySelector('.product-badge')).toBeNull()
    expect(document.querySelector('.product-rating')).toBeNull()
  })
})

describe('ProductCard wishlist', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('uses the shared wishlist state instead of local state', () => {
    const product = products[0]
    renderCard(product)

    const wishlistButton = screen.getByRole('button', {
      name: `Add ${product.name} to wishlist`,
    })
    expect(wishlistButton).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('wishlist-probe')).toHaveTextContent('false')
  })

  it('reflects an already wishlisted product from global state', () => {
    const product = products[0]
    window.localStorage.setItem(
      WISHLIST_STORAGE_KEY,
      JSON.stringify([product.id]),
    )
    renderCard(product)

    const wishlistButton = screen.getByRole('button', {
      name: `Remove ${product.name} from wishlist`,
    })
    expect(wishlistButton).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('wishlist-probe')).toHaveTextContent('true')
  })

  it('adds the product to the shared wishlist and persists it', async () => {
    const user = userEvent.setup()
    const product = products[0]
    renderCard(product)

    await user.click(
      screen.getByRole('button', { name: `Add ${product.name} to wishlist` }),
    )

    expect(screen.getByTestId('wishlist-probe')).toHaveTextContent('true')
    expect(getWishlistStorage()).toEqual([product.id])
  })

  it('removes the product when the wishlisted heart is clicked again', async () => {
    const user = userEvent.setup()
    const product = products[0]
    renderCard(product)

    await user.click(
      screen.getByRole('button', { name: `Add ${product.name} to wishlist` }),
    )
    await user.click(
      screen.getByRole('button', {
        name: `Remove ${product.name} from wishlist`,
      }),
    )

    expect(screen.getByTestId('wishlist-probe')).toHaveTextContent('false')
    expect(getWishlistStorage()).toEqual([])
  })

  it('keeps the wishlist button outside the product-detail link', () => {
    const product = products[0]
    renderCard(product)

    const wishlistButton = screen.getByRole('button', {
      name: `Add ${product.name} to wishlist`,
    })
    expect(wishlistButton.closest('a')).toBeNull()
  })
})
