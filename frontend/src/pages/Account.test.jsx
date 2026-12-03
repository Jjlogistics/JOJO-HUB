import { render, screen, within } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Account from './Account'

const { getProfile, getAllCustomerOrders, authState, addressState, wishlistState } = vi.hoisted(() => ({
  getProfile: vi.fn(),
  getAllCustomerOrders: vi.fn(),
  authState: {
    user: {
      uid: 'customer-1',
      displayName: 'Amara Okafor',
      email: 'amara@example.com',
      photoURL: 'https://images.example.test/avatar.png',
    },
  },
  addressState: { addresses: [], status: 'ready' },
  wishlistState: { wishlistIds: [] },
}))

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: authState.user }),
}))

vi.mock('../services/profileService', () => ({
  getProfile,
  createProfile: vi.fn(),
  updateProfile: vi.fn(),
}))

vi.mock('../services/orderService', () => ({
  getAllCustomerOrders,
}))

vi.mock('../hooks/useSavedAddresses', () => ({
  useSavedAddresses: () => ({
    addresses: addressState.addresses,
    status: addressState.status,
  }),
}))

vi.mock('../hooks/useAppState', () => ({
  useWishlist: () => wishlistState,
}))

function renderAccount() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <Account />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

describe('Account dashboard overview', () => {
  beforeEach(() => {
    authState.user = {
      uid: 'customer-1',
      displayName: 'Amara Okafor',
      email: 'amara@example.com',
      photoURL: 'https://images.example.test/avatar.png',
    }
    getProfile.mockResolvedValue(null)
    getAllCustomerOrders.mockResolvedValue([])
    addressState.addresses = []
    addressState.status = 'ready'
    wishlistState.wishlistIds = []
  })

  it('uses the authenticated customer details and links to working account actions', async () => {
    renderAccount()

    expect(screen.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Amara Okafor')).toBeInTheDocument()
    expect(document.querySelector('.account-avatar img')).toHaveAttribute(
      'src',
      'https://images.example.test/avatar.png',
    )
    expect(await screen.findByText(/when you place an order, it will appear here/i)).toBeInTheDocument()
    const quickLinks = screen.getByRole('navigation', { name: /quick actions/i })
    expect(within(quickLinks).getByRole('link', { name: /browse products/i })).toHaveAttribute('href', '/shop')
    expect(within(quickLinks).getByRole('link', { name: /view orders/i })).toHaveAttribute('href', '/account/orders')
    expect(within(quickLinks).getByRole('link', { name: /manage addresses/i })).toHaveAttribute('href', '/account/addresses')
    expect(within(quickLinks).getByRole('link', { name: /edit profile/i })).toHaveAttribute('href', '/account#profile-details')
    expect(within(quickLinks).getByRole('link', { name: /open wishlist/i })).toHaveAttribute('href', '/wishlist')
  })

  it('uses the authenticated email when no display name is available', async () => {
    authState.user = {
      uid: 'customer-2',
      displayName: '',
      email: 'customer@example.com',
    }

    renderAccount()

    expect(screen.getAllByText('customer@example.com').length).toBeGreaterThan(0)
    expect(screen.queryByText('Email verified')).not.toBeInTheDocument()
    expect(await screen.findByText(/when you place an order, it will appear here/i)).toBeInTheDocument()
  })

  it('shows real order, address and wishlist metrics and recent order statuses', async () => {
    getAllCustomerOrders.mockResolvedValue([
      {
        id: 'order-latest',
        orderNumber: 'JH-20261010-ABC123',
        createdAt: '2026-10-10T12:00:00.000Z',
        status: 'created',
        paymentStatus: 'unpaid',
        currency: 'NGN',
        totalKobo: 300000,
        items: [{ name: 'Gold Pendant Necklace', quantity: 1 }],
      },
      {
        id: 'order-delivered',
        orderNumber: 'JH-20261009-DEF456',
        createdAt: '2026-10-09T12:00:00.000Z',
        status: 'delivered',
        paymentStatus: 'paid',
        currency: 'NGN',
        totalKobo: 250000,
        items: [{ name: 'Silk Scarf', quantity: 2 }],
      },
    ])
    addressState.addresses = [{ id: 'address-1' }, { id: 'address-2' }]
    wishlistState.wishlistIds = ['product-1', 'product-2', 'product-3']
    renderAccount()

    const readMetric = (label) => {
      const card = screen.getByText(label).closest('.account-metric-card')
      return card.querySelector('.account-metric-value').textContent
    }

    expect(await screen.findByText('JH-20261010-ABC123')).toBeInTheDocument()
    expect(readMetric('Total orders')).toBe('2')
    expect(readMetric('Pending orders')).toBe('1')
    expect(readMetric('Saved addresses')).toBe('2')
    expect(readMetric('Wishlist items')).toBe('3')
    expect(screen.getByText('Payment Pending')).toBeInTheDocument()
    expect(screen.getByText('Paid')).toBeInTheDocument()
    expect(screen.getByText('Gold Pendant Necklace × 1')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /view all orders/i })).toHaveAttribute('href', '/account/orders')
  })

  it('shows loading for metrics while backend data is pending', () => {
    getAllCustomerOrders.mockImplementation(() => new Promise(() => {}))
    addressState.status = 'loading'
    renderAccount()

    expect(screen.getAllByText(/Loading/).length).toBeGreaterThanOrEqual(3)
  })

  it('shows unavailable order and address metrics when backend reads fail', async () => {
    getAllCustomerOrders.mockRejectedValue({ code: 'unavailable' })
    addressState.status = 'error'
    renderAccount()

    expect(await screen.findByRole('heading', { name: 'Orders unavailable', level: 3 })).toBeInTheDocument()
    const totalOrders = screen.getByText('Total orders').closest('.account-metric-card')
    const pendingOrders = screen.getByText('Pending orders').closest('.account-metric-card')
    const savedAddresses = screen.getByText('Saved addresses').closest('.account-metric-card')
    expect(totalOrders.querySelector('.account-metric-value')).toHaveTextContent('Unavailable')
    expect(pendingOrders.querySelector('.account-metric-value')).toHaveTextContent('Unavailable')
    expect(savedAddresses.querySelector('.account-metric-value')).toHaveTextContent('Unavailable')
  })
})
