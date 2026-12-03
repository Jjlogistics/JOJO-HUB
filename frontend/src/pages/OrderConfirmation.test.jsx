import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import OrderConfirmation from './OrderConfirmation'

const {
  currentUser,
  setCurrentUser,
  getCustomerOrderById,
  getCustomerOrders,
  initiateKorapayPayment,
  openKorapaySandboxCheckout,
} = vi.hoisted(() => {
  let user = { uid: 'customer-1' }
  return {
    currentUser: { get: () => user },
    setCurrentUser: (next) => { user = next },
    getCustomerOrderById: vi.fn(),
    getCustomerOrders: vi.fn(),
    initiateKorapayPayment: vi.fn(),
    openKorapaySandboxCheckout: vi.fn(),
  }
})

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: currentUser.get() }),
}))

vi.mock('../hooks/useCurrency', () => ({
  useCurrency: () => ({
    formatPrice: (amount) => ({ text: `₦${amount}` }),
  }),
}))

vi.mock('../services/orderService', () => ({
  getCustomerOrderById,
  getCustomerOrders,
  initiateKorapayPayment,
}))

vi.mock('../services/korapayCheckout', () => ({
  openKorapaySandboxCheckout,
}))

const orderFixture = (overrides = {}) => ({
  id: 'order-1',
  orderNumber: 'JH-20261016-ABC123',
  createdAt: '2026-10-16T12:00:00.000Z',
  status: 'pending_payment',
  paymentStatus: 'unpaid',
  fulfillmentStatus: 'pending',
  currency: 'NGN',
  subtotalKobo: 100000,
  shippingKobo: 500000,
  totalKobo: 600000,
  items: [],
  deliveryAddress: {},
  ...overrides,
})

function renderOrderConfirmation() {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[{
        pathname: '/checkout/confirmation',
        state: { order: { orderId: 'order-1', orderNumber: 'JH-20261016-ABC123' } },
      }]}>
        <OrderConfirmation />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

describe('OrderConfirmation sandbox payment states', () => {
  beforeEach(() => {
    setCurrentUser({ uid: 'customer-1' })
    vi.clearAllMocks()
    getCustomerOrderById.mockResolvedValue(orderFixture())
    getCustomerOrders.mockResolvedValue([])
    initiateKorapayPayment.mockResolvedValue({
      provider: 'korapay',
      environment: 'sandbox',
      publicKey: 'pk_test_fixture',
      reference: 'JH-SBX-0123456789ABCDEF01234567',
      amount: 1100,
      currency: 'NGN',
      customer: { name: 'Test Customer', email: 'test@example.invalid' },
      orderId: 'order-1',
    })
    openKorapaySandboxCheckout.mockResolvedValue(undefined)
  })

  it('keeps payment pending after a browser success callback', async () => {
    renderOrderConfirmation()
    const payButton = await screen.findByRole('button', { name: /pay with kora \(sandbox\)/i })
    fireEvent.click(payButton)
    await waitFor(() => expect(openKorapaySandboxCheckout).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: /pay with kora/i })).not.toBeInTheDocument()
    const callbacks = openKorapaySandboxCheckout.mock.calls[0][1]
    await act(async () => callbacks.onSuccess({ status: 'success' }))

    expect(await screen.findByText(/browser response is not proof of payment/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Payment Pending' })).toBeInTheDocument()
  })

  it('shows success only after refreshed server order state is paid', async () => {
    getCustomerOrderById
      .mockResolvedValueOnce(orderFixture())
      .mockResolvedValueOnce(orderFixture({ status: 'paid', paymentStatus: 'paid' }))
    renderOrderConfirmation()
    fireEvent.click(await screen.findByRole('button', { name: /pay with kora \(sandbox\)/i }))
    await waitFor(() => expect(openKorapaySandboxCheckout).toHaveBeenCalled())
    await act(async () => openKorapaySandboxCheckout.mock.calls[0][1].onSuccess({ status: 'success' }))

    expect(await screen.findByRole('heading', { name: 'Payment Confirmed' })).toBeInTheDocument()
    expect(getCustomerOrderById).toHaveBeenCalledTimes(2)
  })

  it('displays a failure state only from the server order status', async () => {
    getCustomerOrderById.mockResolvedValue(
      orderFixture({ status: 'failed', paymentStatus: 'failed' }),
    )
    renderOrderConfirmation()

    expect(await screen.findByRole('heading', { name: 'Payment Not Completed' })).toBeInTheDocument()
    expect(screen.getAllByText('Payment Failed').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /pay with kora/i })).not.toBeInTheDocument()
  })

  it('requires authentication before showing order details', async () => {
    setCurrentUser(null)
    renderOrderConfirmation()
    expect(await screen.findByText(/sign in/i)).toBeInTheDocument()
  })

  it('shows unavailable context when no order id is present', async () => {
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={[{ pathname: '/checkout/confirmation', state: { order: { foo: 'bar' } } }]}>
          <OrderConfirmation />
        </MemoryRouter>
      </HelmetProvider>,
    )
    expect(await screen.findByText(/no order found/i)).toBeInTheDocument()
  })

  it('does not render backend-unavailable order from state', async () => {
    getCustomerOrderById.mockResolvedValue(null)
    renderOrderConfirmation()
    expect(await screen.findByText(/no order found/i)).toBeInTheDocument()
  })

  it('shows error on retrieval failure', async () => {
    getCustomerOrderById.mockRejectedValue(new Error('fail'))
    renderOrderConfirmation()
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
  })
})
