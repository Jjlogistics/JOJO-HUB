const { useSavedAddressesMock } = vi.hoisted(() => ({
  useSavedAddressesMock: vi.fn(() => ({
    addresses: [],
    status: 'ready',
    error: null,
    isPending: false,
    refresh: vi.fn(),
    addAddress: vi.fn(),
    updateAddress: vi.fn(),
    removeAddress: vi.fn(),
    setDefaultAddress: vi.fn(),
  })),
}))

vi.mock('../hooks/useSavedAddresses', () => ({
  useSavedAddresses: useSavedAddressesMock,
}))

vi.mock('../services/addressService', () => ({
  MAX_SAVED_ADDRESSES: 15,
}))

import { render, screen } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest'
import i18n from '../i18n'
import Addresses from './Addresses'

function renderAddresses() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <Addresses />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

const mockAddress = {
  id: 'address-1',
  label: 'Home',
  firstName: 'Amara',
  lastName: 'Okafor',
  street: '12 Marina Road',
  apartment: 'Suite 4',
  city: 'Lagos',
  stateRegion: 'Lagos',
  postalCode: '100001',
  country: 'NG',
  phone: '+2348031234567',
  isDefault: true,
}

describe('Addresses page', () => {
  beforeEach(() => {
    i18n.changeLanguage('en')
    useSavedAddressesMock.mockReturnValue({
      addresses: [],
      status: 'ready',
      error: null,
      isPending: false,
      refresh: vi.fn(),
      addAddress: vi.fn(),
      updateAddress: vi.fn(),
      removeAddress: vi.fn(),
      setDefaultAddress: vi.fn(),
    })
  })

  afterEach(() => {
    i18n.changeLanguage('en')
  })

  it('renders addresses heading and description', () => {
    renderAddresses()
    expect(screen.getByRole('heading', { name: 'Saved Addresses' })).toBeInTheDocument()
    expect(screen.getByText('Delivery addresses saved to your JOJO HUB account.')).toBeInTheDocument()
  })

  it('shows add address button when no addresses exist', () => {
    renderAddresses()
    expect(screen.getByRole('button', { name: 'Add Address' })).toBeInTheDocument()
  })

  it('shows empty state when no addresses exist', () => {
    renderAddresses()
    expect(screen.getByRole('heading', { name: 'No saved addresses yet' })).toBeInTheDocument()
    expect(screen.getByText('Save a delivery address to check out faster next time.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add Your First Address' })).toBeInTheDocument()
  })

  it('shows loading state while addresses are loading', () => {
    useSavedAddressesMock.mockReturnValue({
      addresses: [],
      status: 'loading',
      error: null,
      isPending: false,
      refresh: vi.fn(),
      addAddress: vi.fn(),
      updateAddress: vi.fn(),
      removeAddress: vi.fn(),
      setDefaultAddress: vi.fn(),
    })
    renderAddresses()
    expect(screen.getByText('Loading saved addresses…')).toBeInTheDocument()
  })

  it('shows error state when addresses fail to load', () => {
    useSavedAddressesMock.mockReturnValue({
      addresses: [],
      status: 'error',
      error: 'Network error',
      isPending: false,
      refresh: vi.fn(),
      addAddress: vi.fn(),
      updateAddress: vi.fn(),
      removeAddress: vi.fn(),
      setDefaultAddress: vi.fn(),
    })
    renderAddresses()
    expect(screen.getByRole('heading', { name: 'Addresses unavailable' })).toBeInTheDocument()
    expect(screen.getByText('Network error')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('renders address list with cards when addresses exist', () => {
    useSavedAddressesMock.mockReturnValue({
      addresses: [mockAddress],
      status: 'ready',
      error: null,
      isPending: false,
      refresh: vi.fn(),
      addAddress: vi.fn(),
      updateAddress: vi.fn(),
      removeAddress: vi.fn(),
      setDefaultAddress: vi.fn(),
    })
    renderAddresses()
    expect(screen.getByText('Amara Okafor')).toBeInTheDocument()
    expect(screen.getByText(/12 Marina Road/)).toBeInTheDocument()
    expect(screen.getByText(/Lagos/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
  })

  it('does not show set as default button for default address', () => {
    useSavedAddressesMock.mockReturnValue({
      addresses: [{ ...mockAddress, isDefault: true }],
      status: 'ready',
      error: null,
      isPending: false,
      refresh: vi.fn(),
      addAddress: vi.fn(),
      updateAddress: vi.fn(),
      removeAddress: vi.fn(),
      setDefaultAddress: vi.fn(),
    })
    renderAddresses()
    expect(screen.queryByRole('button', { name: 'Set as Default' })).not.toBeInTheDocument()
  })

  it('shows set as default button for non-default address', () => {
    useSavedAddressesMock.mockReturnValue({
      addresses: [{ ...mockAddress, isDefault: false }],
      status: 'ready',
      error: null,
      isPending: false,
      refresh: vi.fn(),
      addAddress: vi.fn(),
      updateAddress: vi.fn(),
      removeAddress: vi.fn(),
      setDefaultAddress: vi.fn(),
    })
    renderAddresses()
    expect(screen.getByRole('button', { name: 'Set as Default' })).toBeInTheDocument()
  })

  it('shows address limit reached when at capacity', () => {
    useSavedAddressesMock.mockReturnValue({
      addresses: Array.from({ length: 15 }, (_, i) => ({ ...mockAddress, id: `addr-${i}` })),
      status: 'ready',
      error: null,
      isPending: false,
      refresh: vi.fn(),
      addAddress: vi.fn(),
      updateAddress: vi.fn(),
      removeAddress: vi.fn(),
      setDefaultAddress: vi.fn(),
    })
    renderAddresses()
    expect(screen.getByText('You have reached the limit of 15 saved delivery addresses. Delete one to add another.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add Address' })).not.toBeInTheDocument()
  })

  it('renders French addresses text', () => {
    i18n.changeLanguage('fr')
    renderAddresses()
    expect(screen.getByRole('heading', { name: 'Adresses enregistrées' })).toBeInTheDocument()
  })
})
