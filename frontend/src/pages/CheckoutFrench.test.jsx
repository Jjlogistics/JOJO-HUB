import { render, screen } from '@testing-library/react'
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import i18n from '../i18n'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import Checkout from './Checkout'
import { AuthProvider } from '../context/AuthProvider'
import { CurrencyProvider } from '../context/CurrencyProvider'
import { AppProvider } from '../context/AppProvider'

const { addToCart, clearCart } = vi.hoisted(() => ({
  addToCart: vi.fn(),
  clearCart: vi.fn(),
}))

const { addresses, status: addressStatus, addAddress } = vi.hoisted(() => ({
  addresses: [],
  status: 'ready',
  addAddress: vi.fn(),
}))

const { rateTable } = vi.hoisted(() => ({
  rateTable: null,
}))

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { uid: 'customer-1', email: 'amara@example.com' },
    isAuthenticated: true,
    loading: false,
  }),
}))

vi.mock('../../hooks/useCart', () => ({
  useCart: () => ({
    cartItems: [],
    clearCart,
    addToCart,
  }),
}))

vi.mock('../../hooks/useCurrency', () => ({
  useCurrency: () => ({ rateTable, convert: vi.fn(), currency: 'NGN', formatPrice: vi.fn() }),
}))

vi.mock('../../hooks/useSavedAddresses', () => ({
  useSavedAddresses: () => ({
    addresses,
    status: addressStatus,
    error: null,
    addAddress,
  }),
}))

vi.mock('../../services/orderService', () => ({
  createOrder: vi.fn(),
  getCheckoutPromotionPreview: vi.fn(),
}))

vi.mock('../../data/specialDelivery', () => ({
  getSpecialDeliveryOptionBySlug: vi.fn(() => null),
}))

vi.mock('../../data/products', () => ({
  getProductBySlug: vi.fn(() => null),
}))

vi.mock('../../utils/addressValidation', () => ({
  mapAddressDocumentToForm: vi.fn(() => null),
  mapAddressFormToDocument: vi.fn(() => ({})),
  mapAddressFormToOrder: vi.fn(() => ({})),
}))

vi.mock('../../utils/shippingCalculation', () => ({
  calculateShippingBreakdownPreview: vi.fn(() => null),
  getSpecialDeliveryLinesFromCart: vi.fn(() => []),
}))

vi.mock('../../utils/cartPricing', () => ({
  calculateCartSubtotals: vi.fn(() => ({})),
}))

vi.mock('../../data/countries', () => ({
  getCountryByCode: vi.fn(() => ({ code: 'US', name: 'United States', callingCode: '+1' })),
  isDestinationInList: vi.fn(() => false),
}))

function renderCheckout(locale = 'en') {
  i18n.changeLanguage(locale)
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/checkout']}>
        <AuthProvider>
          <CurrencyProvider>
            <AppProvider>
              <Checkout />
            </AppProvider>
          </CurrencyProvider>
        </AuthProvider>
      </MemoryRouter>
    </HelmetProvider>,
  )
}

describe('Checkout French localization regression', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    i18n.changeLanguage('en')
  })

  it('renders checkout title in French', async () => {
    renderCheckout('fr')
    await screen.findByText('Paiement')
    expect(screen.getByText('Paiement')).toBeInTheDocument()
  })

  it('renders checkout title in English', async () => {
    renderCheckout('en')
    await screen.findByRole('heading', { name: 'Checkout' })
    expect(screen.getByRole('heading', { name: 'Checkout' })).toBeInTheDocument()
  })

  it('renders empty cart state in French', async () => {
    renderCheckout('fr')
    expect(await screen.findByText('Votre panier est vide')).toBeInTheDocument()
    expect(screen.getByText('Retour à la boutique')).toBeInTheDocument()
  })

  it('renders empty cart state in English', async () => {
    renderCheckout('en')
    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument()
    expect(screen.getByText('Return to Shop')).toBeInTheDocument()
  })

  it('keeps English as default language', async () => {
    renderCheckout()
    expect(screen.getByRole('heading', { name: 'Checkout' })).toBeInTheDocument()
  })
})
