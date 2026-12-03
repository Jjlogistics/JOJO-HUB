import { render, screen, waitFor } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AccountOrders from './AccountOrders'

const { getCustomerOrders, authState } = vi.hoisted(() => ({
  getCustomerOrders: vi.fn(),
  authState: {
    user: {
      uid: 'customer-1',
      email: 'amara@example.com',
    },
  },
}))

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: authState.user }),
}))

vi.mock('../services/orderService', () => ({
  getCustomerOrders,
}))

vi.mock('../hooks/useCurrency', () => ({
  useCurrency: () => ({
    formatPrice: vi.fn((amount) => ({ text: `₦${amount.toLocaleString()}` })),
  }),
}))

function renderAccountOrders(initialEntries = ['/account/orders']) {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <AccountOrders />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

const createMockOrder = (overrides = {}) => ({
  id: 'order-1',
  orderNumber: 'JH-20261010-ABC123',
  createdAt: '2026-10-10T12:00:00.000Z',
  status: 'created',
  paymentStatus: 'unpaid',
  fulfillmentStatus: 'pending',
  currency: 'NGN',
  subtotalKobo: 250000,
  shippingKobo: 500000,
  totalKobo: 750000,
  items: [
    {
      name: 'Gold Pendant Necklace',
      quantity: 1,
      unitPriceKobo: 250000,
      variants: {},
      personalization: {},
    },
  ],
  deliveryAddress: {
    firstName: 'Amara',
    lastName: 'Okafor',
    street: '123 Victoria Island',
    city: 'Lagos',
    stateRegion: 'Lagos',
    postalCode: '101241',
    country: 'Nigeria',
    phone: '+2348000000000',
  },
  specialDeliveryLines: [],
  ...overrides,
})

describe('AccountOrders page', () => {
  beforeEach(() => {
    authState.user = {
      uid: 'customer-1',
      email: 'amara@example.com',
    }
    getCustomerOrders.mockResolvedValue([])
  })

  it('shows loading state initially', () => {
    getCustomerOrders.mockImplementation(() => new Promise(() => {}))
    renderAccountOrders()

    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.getByText(/loading your orders/i)).toBeInTheDocument()
  })

  it('shows empty state when no orders exist', async () => {
    getCustomerOrders.mockResolvedValue([])
    renderAccountOrders()

    await waitFor(() => {
      expect(screen.getByText(/no orders yet/i)).toBeInTheDocument()
    })
    expect(screen.getByText(/when you place an order, it will appear here/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /start shopping/i })).toHaveAttribute('href', '/shop')
  })

  it('shows error state when fetch fails', async () => {
    getCustomerOrders.mockRejectedValue({ code: 'unavailable' })
    renderAccountOrders()

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument()
    })
    expect(screen.getByText(/unable to load orders/i)).toBeInTheDocument()
    expect(screen.getByText(/network error/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })

  it('renders order list with correct data', async () => {
    const mockOrder = createMockOrder()
    getCustomerOrders.mockResolvedValue([mockOrder])
    renderAccountOrders()

    await waitFor(() => {
      expect(screen.getByText('JH-20261010-ABC123')).toBeInTheDocument()
    })

    expect(screen.getByText(/order created/i)).toBeInTheDocument()
    expect(screen.getByText(/payment pending/i)).toBeInTheDocument()
    expect(screen.getByText(/ngn\s*7,500\.00/i)).toBeInTheDocument()
    expect(screen.getByText('Gold Pendant Necklace × 1')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /view details/i })).toHaveAttribute('href', '/account/orders/order-1')
  })

  it('shows correct status badges for different order statuses', async () => {
    const statuses = [
      { status: 'created', label: 'Order Created' },
      { status: 'processing', label: 'Processing' },
      { status: 'shipped', label: 'Shipped' },
      { status: 'delivered', label: 'Delivered' },
      { status: 'cancelled', label: 'Cancelled' },
    ]

    for (const { status, label } of statuses) {
      getCustomerOrders.mockResolvedValue([createMockOrder({ id: `order-${status}`, status })])
      const { unmount } = renderAccountOrders()
      await waitFor(() => {
        expect(screen.getByText(label)).toBeInTheDocument()
      })
      unmount()
    }
  })

  it('shows correct payment status badges', async () => {
    const paymentStatuses = [
      { paymentStatus: 'unpaid', label: 'Payment Pending' },
      { paymentStatus: 'paid', label: 'Paid' },
      { paymentStatus: 'refunded', label: 'Refunded' },
    ]

    for (const { paymentStatus, label } of paymentStatuses) {
      getCustomerOrders.mockResolvedValue([createMockOrder({ id: `order-${paymentStatus}`, paymentStatus })])
      const { unmount } = renderAccountOrders()
      await waitFor(() => {
        expect(screen.getByText(label)).toBeInTheDocument()
      })
      unmount()
    }
  })

  it('never displays "Paid" for unpaid orders', async () => {
    getCustomerOrders.mockResolvedValue([createMockOrder({ paymentStatus: 'unpaid' })])
    renderAccountOrders()

    await waitFor(() => {
      expect(screen.getByText('Payment Pending')).toBeInTheDocument()
    })
    expect(screen.queryByText('Paid')).not.toBeInTheDocument()
  })

  it('handles authentication error', async () => {
    authState.user = null
    getCustomerOrders.mockResolvedValue([])
    renderAccountOrders()

    await waitFor(() => {
      expect(screen.getByText(/please sign in to view your orders/i)).toBeInTheDocument()
    })
  })

  it('shows multiple orders correctly', async () => {
    const orders = [
      createMockOrder({ id: 'order-1', orderNumber: 'JH-20261010-ABC123', createdAt: '2026-10-10T12:00:00.000Z' }),
      createMockOrder({ id: 'order-2', orderNumber: 'JH-20261009-DEF456', createdAt: '2026-10-09T12:00:00.000Z' }),
    ]
    getCustomerOrders.mockResolvedValue(orders)
    renderAccountOrders()

    await waitFor(() => {
      expect(screen.getByText('JH-20261010-ABC123')).toBeInTheDocument()
      expect(screen.getByText('JH-20261009-DEF456')).toBeInTheDocument()
    })
  })

  it('shows load more button when more orders available', async () => {
    const manyOrders = Array.from({ length: 20 }, (_, i) =>
      createMockOrder({ id: `order-${i}`, orderNumber: `JH-20261010-${i}` })
    )
    getCustomerOrders.mockResolvedValue(manyOrders)
    renderAccountOrders()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /load more orders/i })).toBeInTheDocument()
    })
  })

  it('does not show load more button when no more orders', async () => {
    getCustomerOrders.mockResolvedValue([createMockOrder()])
    renderAccountOrders()

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /load more orders/i })).not.toBeInTheDocument()
    })
  })
})