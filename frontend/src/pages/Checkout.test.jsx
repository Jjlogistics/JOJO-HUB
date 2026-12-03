import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, beforeEach, vi } from 'vitest'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import Checkout from './Checkout'
import { AuthProvider } from '../context/AuthProvider'
import { CurrencyProvider } from '../context/CurrencyProvider'
import { AppProvider } from '../context/AppProvider'

const { clearCart, createOrder, getCheckoutPromotionPreview } = vi.hoisted(() => ({
  clearCart: vi.fn(),
  createOrder: vi.fn(),
  getCheckoutPromotionPreview: vi.fn(),
}))

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { uid: 'customer-1', email: 'amara@example.com' },
    isAuthenticated: true,
    loading: false,
  }),
}))

vi.mock('../hooks/useAppState', () => ({
  useCart: () => ({
    cartItems: [{ productId: 'p1', productSlug: 'prod-1', quantity: 2, selectedVariants: {}, personalization: {} }],
    clearCart,
    addToCart: vi.fn(),
  }),
}))

vi.mock('../hooks/useCurrency', () => ({
  useCurrency: () => ({ rateTable: null, convert: vi.fn(), currency: 'NGN', formatPrice: vi.fn(() => ({ text: '' })) }),
}))

vi.mock('../hooks/useSavedAddresses', () => ({
  useSavedAddresses: () => ({ addresses: [], status: 'ready', error: null, addAddress: vi.fn() }),
}))

vi.mock('../services/orderService', () => ({
  createOrder,
  getCheckoutPromotionPreview,
}))

vi.mock('../data/catalogConfig', () => ({
  catalogConfig: { allowsOrderSubmission: true, allowsPayment: false },
}))

vi.mock('../data/specialDelivery', () => ({
  getSpecialDeliveryOptionBySlug: vi.fn(() => null),
}))

vi.mock('../data/products', () => ({
  products: [],
  getProductBySlug: vi.fn(() => null),
}))

vi.mock('../utils/addressValidation', () => ({
  mapAddressDocumentToForm: vi.fn(() => null),
  mapAddressFormToDocument: vi.fn(() => ({})),
  mapAddressFormToOrder: vi.fn(() => ({ firstName: 'Ada' })),
}))

vi.mock('../utils/shippingCalculation', () => ({
  calculateShippingBreakdownPreview: vi.fn(() => null),
  getSpecialDeliveryLinesFromCart: vi.fn(() => []),
}))

vi.mock('../utils/cartPricing', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    calculateCartSubtotals: vi.fn(() => ({})),
    hasUnavailableCartPrices: vi.fn(() => false),
    calculateOrderTotal: vi.fn(() => 0),
  }
})

vi.mock('../data/countries', () => ({
  getCountryByCode: vi.fn(() => ({ code: 'US', name: 'United States', callingCode: '+1' })),
  isDestinationInList: vi.fn(() => false),
}))

vi.mock('../components/checkout/DeliveryForm', () => ({
  default: ({ onSubmit }) => (
    <button type="button" onClick={() => onSubmit({ country: 'US', firstName: 'Ada' }, {})}>Submit delivery</button>
  ),
}))

function LocationCapture() {
  const location = useLocation()
  return <div data-testid="location">{location.pathname}:{JSON.stringify(location.state)}</div>
}

function renderCheckout() {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/checkout']}>
        <Routes>
          <Route path="/checkout" element={
            <AuthProvider>
              <CurrencyProvider>
                <AppProvider>
                  <Checkout />
                </AppProvider>
              </CurrencyProvider>
            </AuthProvider>
          } />
          <Route path="/checkout/confirmation" element={<LocationCapture />} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  )
}

describe('Checkout purchase safeguards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCheckoutPromotionPreview.mockResolvedValue({})
    createOrder.mockRejectedValue(new Error('Purchases are unavailable in preview.'))
  })

  it('keeps order submission disabled at the service level when Place Order is clicked', async () => {
    const user = userEvent.setup()
    renderCheckout()
    await user.click(screen.getByRole('button', { name: /submit delivery/i }))
    await user.click(screen.getByRole('button', { name: /place order/i }))

    expect(createOrder).toHaveBeenCalled()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Purchases are unavailable in preview.',
    )
    expect(clearCart).not.toHaveBeenCalled()
    expect(screen.queryByTestId('location')).not.toBeInTheDocument()
  })
})
