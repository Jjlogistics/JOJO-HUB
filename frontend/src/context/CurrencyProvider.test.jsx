import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CurrencyProvider } from './CurrencyProvider'
import { AuthProvider } from './AuthProvider'
import { AppProvider } from './AppProvider'
import { useCurrency } from '../hooks/useCurrency'
import { useApp } from '../hooks/useAppState'
import { EMPTY_RATE_TABLE } from '../utils/currency'

const CURRENCY_STORAGE_KEY = 'jojohub.currency'

const authState = vi.hoisted(() => ({ user: null }))

vi.mock('../services/newAuthService', () => ({
  newAuthService: {
    me: () => Promise.resolve({ user: authState.user }),
    register: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
  },
}))

vi.mock('../services/adminService', () => ({
  getAdminMe: () => Promise.resolve({ admin: null }),
  adminLogin: vi.fn(),
  adminLogout: vi.fn(),
}))

const profileState = vi.hoisted(() => ({
  profile: null,
  updates: [],
}))

vi.mock('../services/profileService', () => ({
  getProfile: vi.fn(async () => profileState.profile),
  updateProfile: vi.fn(async (uid, fields) => {
    profileState.updates.push({ uid, fields })
  }),
}))

const freshRates = {
  rates: { USD: 1500, EUR: 1650 },
  updatedAt: Date.now(),
  source: 'test-source',
}

function CurrencyProbe({ amount = 49.99, sourceCurrency = 'USD' }) {
  const { currency, rateStatus, formatPrice } = useCurrency()
  const price = formatPrice(amount, sourceCurrency)
  return (
    <div>
      <span data-testid="currency">{currency}</span>
      <span data-testid="rate-status">{rateStatus}</span>
      <span data-testid="price-text">{price.text}</span>
      <span data-testid="price-converted">{String(price.converted)}</span>
    </div>
  )
}

function SetCurrencyButton({ currency }) {
  const { setCurrency } = useCurrency()
  return (
    <button type="button" onClick={() => setCurrency(currency)}>
      {`Set ${currency}`}
    </button>
  )
}

function renderProvider({ loadRates, children } = {}) {
  return render(
    <AuthProvider>
      <CurrencyProvider loadRates={loadRates}>
        {children}
      </CurrencyProvider>
    </AuthProvider>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  authState.user = null
  profileState.profile = null
  profileState.updates = []
})

describe('CurrencyProvider preference handling', () => {
  it('defaults to USD for new customer sessions', () => {
    renderProvider({ children: <CurrencyProbe /> })
    expect(screen.getByTestId('currency')).toHaveTextContent('USD')
  })

  it('restores the stored guest preference', () => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'EUR')
    renderProvider({ children: <CurrencyProbe /> })
    expect(screen.getByTestId('currency')).toHaveTextContent('EUR')
  })

  it('falls back to USD for an invalid stored preference', () => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'GBP')
    renderProvider({ children: <CurrencyProbe /> })
    expect(screen.getByTestId('currency')).toHaveTextContent('USD')
  })

  it('switches the display currency and persists it for guests', async () => {
    const user = userEvent.setup()
    renderProvider({
      children: (
        <>
          <CurrencyProbe />
          <SetCurrencyButton currency="USD" />
        </>
      ),
    })

    await user.click(screen.getByRole('button', { name: 'Set USD' }))

    expect(screen.getByTestId('currency')).toHaveTextContent('USD')
    expect(window.localStorage.getItem(CURRENCY_STORAGE_KEY)).toBe('USD')
  })

  it('rejects an unsupported currency without changing state', async () => {
    const user = userEvent.setup()
    renderProvider({
      children: (
        <>
          <CurrencyProbe />
          <SetCurrencyButton currency="GBP" />
        </>
      ),
    })

    await user.click(screen.getByRole('button', { name: 'Set GBP' }))

    expect(screen.getByTestId('currency')).toHaveTextContent('USD')
    expect(window.localStorage.getItem(CURRENCY_STORAGE_KEY)).toBeNull()
  })

  it('applies the signed-in customer profile preference', async () => {
    authState.user = { uid: 'user-1', email: 'ada@example.com' }
    profileState.profile = { preferredCurrency: 'EUR' }
    renderProvider({ children: <CurrencyProbe /> })

    await waitFor(() =>
      expect(screen.getByTestId('currency')).toHaveTextContent('EUR'),
    )
    expect(window.localStorage.getItem(CURRENCY_STORAGE_KEY)).toBe('EUR')
  })

  it('persists currency changes to the customer profile', async () => {
    const user = userEvent.setup()
    authState.user = { uid: 'user-1', email: 'ada@example.com' }
    profileState.profile = { preferredCurrency: 'NGN' }
    renderProvider({
      children: (
        <>
          <CurrencyProbe />
          <SetCurrencyButton currency="USD" />
        </>
      ),
    })

    await waitFor(() =>
      expect(screen.getByTestId('currency')).toHaveTextContent('NGN'),
    )
    await user.click(screen.getByRole('button', { name: 'Set USD' }))

    expect(profileState.updates).toEqual([
      { uid: 'user-1', fields: { preferredCurrency: 'USD' } },
    ])
  })
})

describe('CurrencyProvider conversion handling', () => {
  it('shows unavailable when no rates available after loading', async () => {
    // With USD default display, USD source amounts remain displayable without conversion.
    renderProvider({
      loadRates: async () => ({ ...EMPTY_RATE_TABLE }),
      children: <CurrencyProbe />,
    })
    await waitFor(() =>
      expect(screen.getByTestId('rate-status')).toHaveTextContent('unavailable'),
    )
    expect(screen.getByTestId('currency')).toHaveTextContent('USD')
    expect(screen.getByTestId('price-text')).toHaveTextContent('$49.99')
    expect(screen.getByTestId('price-converted')).toHaveTextContent('true')
  })

  it('converts through the NGN pivot once verified rates load', async () => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'NGN')
    renderProvider({
      loadRates: async () => freshRates,
      children: <CurrencyProbe />,
    })

    // 49.99 USD × 1500 NGN per USD. The symbol depends
    // on the runtime ICU data (₦ or the NGN code).
    await waitFor(() =>
      expect(screen.getByTestId('price-text')).toHaveTextContent(
        /^(₦|NGN\s?)74,985\.00$/,
      ),
    )
    expect(screen.getByTestId('price-converted')).toHaveTextContent('true')
    expect(screen.getByTestId('rate-status')).toHaveTextContent('available')
  })

  it('uses development fallback rates in test environment', () => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'NGN')
    // In test environment (VITE_CATALOG_MODE=development), fallback rates are provided
    renderProvider({ children: <CurrencyProbe /> })
    // Should convert using fallback rates: 49.99 USD × 1600 = 79,984 NGN
    expect(screen.getByTestId('price-text')).toHaveTextContent(/79,984/)
    expect(screen.getByTestId('price-converted')).toHaveTextContent('true')
    expect(screen.getByTestId('rate-status')).toHaveTextContent('available')
  })
})

describe('CurrencyProvider cart isolation', () => {
  it('never touches the cart when the currency changes', async () => {
    const user = userEvent.setup()

    function CartProbe() {
      const { cartItems, cartCount, addToCart } = useApp()
      const { currency } = useCurrency()
      return (
        <div>
          <span data-testid="currency">{currency}</span>
          <span data-testid="cart-count">{cartCount}</span>
          <span data-testid="cart-line">
            {cartItems[0]
              ? `${cartItems[0].productId}:${cartItems[0].quantity}`
              : 'empty'}
          </span>
          <button
            type="button"
            onClick={() =>
              addToCart({
                productId: 'classic-rose-bouquet',
                productSlug: 'classic-rose-bouquet',
                productName: 'Classic Rose Bouquet',
                quantity: 1,
                unitPrice: 49.99,
                currency: 'USD',
              })
            }
          >
            Add to cart
          </button>
          <SetCurrencyButton currency="EUR" />
        </div>
      )
    }

    render(
      <AuthProvider>
        <AppProvider>
          <CurrencyProvider>
            <CartProbe />
          </CurrencyProvider>
        </AppProvider>
      </AuthProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Add to cart' }))
    expect(screen.getByTestId('cart-count')).toHaveTextContent('1')

    await user.click(screen.getByRole('button', { name: 'Set EUR' }))

    expect(screen.getByTestId('currency')).toHaveTextContent('EUR')
    expect(screen.getByTestId('cart-count')).toHaveTextContent('1')
    expect(screen.getByTestId('cart-line')).toHaveTextContent(
      'classic-rose-bouquet:1',
    )
    expect(JSON.parse(window.localStorage.getItem('jojohub.cart'))).toHaveLength(1)
  })
})
