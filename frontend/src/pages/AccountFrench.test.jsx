import { render, screen } from '@testing-library/react'
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import i18n from '../i18n'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import Account from './Account'

const { getProfile, getAllCustomerOrders, authState, addressState, wishlistState } =
  vi.hoisted(() => ({
    getProfile: vi.fn(),
    getAllCustomerOrders: vi.fn(),
    authState: {
      user: {
        uid: 'customer-1',
        displayName: 'Amara Okafor',
        email: 'amara@example.com',
        emailVerified: true,
        photoURL: 'https://images.example.test/avatar.png',
      },
    },
    addressState: { addresses: [], status: 'ready' },
    wishlistState: { wishlistIds: [] },
  }))

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: authState.user }),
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

vi.mock('../services/profileService', () => ({
  getProfile,
}))

vi.mock('../services/orderService', () => ({
  getAllCustomerOrders,
}))

function renderAccount(locale = 'en') {
  i18n.changeLanguage(locale)
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <Account />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

describe('Account French rendering', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.user = {
      uid: 'customer-1',
      displayName: 'Amara Okafor',
      email: 'amara@example.com',
      emailVerified: true,
      photoURL: 'https://images.example.test/avatar.png',
    }
    getProfile.mockResolvedValue(null)
    getAllCustomerOrders.mockResolvedValue([])
    addressState.addresses = []
    addressState.status = 'ready'
    wishlistState.wishlistIds = []
  })

  afterEach(() => {
    i18n.changeLanguage('en')
  })

  it('renders French dashboard text', async () => {
    renderAccount('fr')
    expect(screen.getByRole('heading', { name: 'Tableau de bord', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Votre activité')).toBeInTheDocument()
    expect(await screen.findByText('Configurer votre profil')).toBeInTheDocument()
    expect(await screen.findByText('Aucune commande pour le moment')).toBeInTheDocument()
  })

  it('still renders English dashboard text', async () => {
    renderAccount('en')
    expect(screen.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Your activity')).toBeInTheDocument()
    expect(await screen.findByText('Set up your profile')).toBeInTheDocument()
    expect(await screen.findByText('No orders yet')).toBeInTheDocument()
  })
})
