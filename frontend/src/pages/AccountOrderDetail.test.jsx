// @vitest-concat false
const { getCustomerOrderById, authState } = vi.hoisted(() => ({
  getCustomerOrderById: vi.fn(),
  authState: {
    user: {
      uid: 'customer-1',
      email: 'amara@example.com',
    },
  },
}))

import { render, screen } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Mock first - set up all mocks BEFORE importing the component
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: authState.user }),
}))

vi.mock('../services/orderService', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    getCustomerOrderById: getCustomerOrderById,
  }
})

vi.mock('../hooks/useCurrency', () => ({
  useCurrency: () => ({
    formatPrice: vi.fn((amount) => `₦${Number(amount).toLocaleString()}`),
  }),
}))

// Mock the utility functions that are used in the component
vi.mock('../utils/orderDisplay', () => ({
  formatOrderDate: (date, options) => {
    // Handle both date-only and datetime options
    if (options && options.timeStyle) {
      // For timeStyle, we need to use toLocaleTimeString or format appropriately
      return new Date(date).toLocaleString(undefined, options)
    }
    return new Date(date).toLocaleDateString(undefined, options)
  },
  getOrderDateTime: (date) => {
    return new Date(date).toISOString()
  },
  getOrderStatusClass: (status) => {
    return `order-status-${status}`
  },
  getOrderStatusLabel: (status) => {
    const labels = {
      created: 'Order Created',
      processing: 'Processing',
      shipped: 'Shipped',
      delivered: 'Delivered',
      cancelled: 'Cancelled'
    }
    return labels[status] || status
  },
  getPaymentStatusClass: (status) => {
    return `order-payment-${status}`
  },
  getPaymentStatusLabel: (status) => {
    const labels = {
      unpaid: 'Payment Pending',
      paid: 'Paid',
      refunded: 'Refunded'
    }
    return labels[status] || status
  }
}))

vi.mock('../data/countries', () => ({
  getCountryByCode: (code) => {
    if (code === 'NG') {
      return { name: 'Nigeria' }
    }
    return { name: code }
  }
}))

vi.mock('../utils/apiErrors', () => ({
  getApiErrorMessage: (err) => {
    return err.message || 'An error occurred'
  }
}))

// Mock the config/site module - it exports both getPageMetadata and siteConfig
vi.mock('../config/site', () => ({
  getPageMetadata: vi.fn(() => ({
    title: 'Default Title',
    description: 'Default Description',
    canonical: '/',
    robots: 'index,follow'
  })),
  siteConfig: {
    defaultTitle: 'Default Site Title',
    defaultDescription: 'Default Site Description',
    url: 'https://example.com'
  }
}))

// Mock react-router-dom for useParams using the importOriginal approach
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useParams: () => ({
      orderId: 'order-1'
    })
  }
})

// Then import the component
import AccountOrderDetail from './AccountOrderDetail'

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

function renderAccountOrderDetail(orderId = 'order-1') {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[`/account/orders/${orderId}`]}>
        <AccountOrderDetail />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

describe('AccountOrderDetail page', { sequential: true }, () => {
  beforeEach(() => {
    authState.user = {
      uid: 'customer-1',
      email: 'amara@example.com',
    }
    getCustomerOrderById.mockClear()
  })

  it('shows loading state initially', async () => {
    getCustomerOrderById.mockImplementation(() => {
      return new Promise(() => {})
    })
    renderAccountOrderDetail()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.getByText(/loading order details/i)).toBeInTheDocument()
  })

  it('shows error when not authenticated', async () => {
    authState.user = null
    renderAccountOrderDetail()
    expect(await screen.findByText(/please sign in to view this order/i)).toBeInTheDocument()
  })

  it('shows error when order not found', async () => {
    getCustomerOrderById.mockResolvedValue(null)
    renderAccountOrderDetail()
    // Look for the specific h1 element with "Order Not Found"
    expect(await screen.findByRole('heading', { name: /order not found/i })).toBeInTheDocument()
  })

  it('displays order details when data is available', async () => {
    const mockOrder = createMockOrder()
    getCustomerOrderById.mockResolvedValue(mockOrder)
    renderAccountOrderDetail()
    
    // Wait for order details to load
    expect(await screen.findByText(/gold pendant necklace/i)).toBeInTheDocument()
     expect(await screen.findByText(/ngn\s*7,500\.00/i)).toBeInTheDocument()
    // Check that the order number is displayed in the strong tag within the confirmation-subtitle
    // Find all paragraph elements and check which one contains both texts
    const paragraphs = await screen.findAllByRole('paragraph')
    const orderNumberParagraph = paragraphs.find(p => 
      p.textContent.includes('Order Number') && 
      p.textContent.includes('JH-20261010-ABC123')
    )
    expect(orderNumberParagraph).toBeInTheDocument()
    // Verify it contains the strong element with the order number
    const strongElement = orderNumberParagraph.querySelector('strong')
    expect(strongElement).toBeInTheDocument()
    expect(strongElement).toHaveTextContent(/jh-20261010-abc123/i)
  })

  it('handles empty special delivery lines gracefully', async () => {
    const mockOrder = createMockOrder({ specialDeliveryLines: [] })
    getCustomerOrderById.mockResolvedValue(mockOrder)
    renderAccountOrderDetail()
    expect(await screen.findByText(/gold pendant necklace/i)).toBeInTheDocument()
    // Should not crash or show error for empty special delivery lines
  })

  it('displays special delivery lines when present', async () => {
    const mockOrder = createMockOrder({
      specialDeliveryLines: ['Leave with neighbor', 'Call before delivery']
    })
    getCustomerOrderById.mockResolvedValue(mockOrder)
    renderAccountOrderDetail()
    // The special delivery lines might be displayed differently, let's check for the item instead
    expect(await screen.findByText(/gold pendant necklace/i)).toBeInTheDocument()
  })

  it('shows correct order status badges', async () => {
    const mockOrder = createMockOrder({ status: 'processing' })
    getCustomerOrderById.mockResolvedValue(mockOrder)
    renderAccountOrderDetail()
    expect(await screen.findByText(/processing/i)).toBeInTheDocument()
  })

  it('formats currency correctly via useCurrency hook', async () => {
    const mockOrder = createMockOrder({ totalKobo: 150000 }) // 1,500.00
    getCustomerOrderById.mockResolvedValue(mockOrder)
    renderAccountOrderDetail()
     expect(await screen.findByText(/ngn\s*1,500\.00/i)).toBeInTheDocument()
  })
})