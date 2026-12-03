import { render, screen } from '@testing-library/react'
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import i18n from '../../i18n'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import ProfileForm from './ProfileForm'
import AddressFormDialog from './AddressFormDialog'
import AddressCard from './AddressCard'
import DeleteAddressDialog from './DeleteAddressDialog'

const address = {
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

const baseValues = {
  firstName: 'Amara',
  lastName: 'Okafor',
  country: 'NG',
  phone: '+234 803 123 4567',
  preferredCurrency: 'NGN',
}

function renderWithProviders(ui, locale = 'en') {
  i18n.changeLanguage(locale)
  return render(
    <AuthProvider>
      <CurrencyProvider>{ui}</CurrencyProvider>
    </AuthProvider>,
  )
}

describe('French rendering regression', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    i18n.changeLanguage('en')
  })

  describe('ProfileForm', () => {
    it('renders French labels, hint and buttons', () => {
      renderWithProviders(
        <ProfileForm
          initialValues={baseValues}
          isSaving={false}
          onSubmit={vi.fn()}
          onCancel={vi.fn()}
        />,
        'fr',
      )
      expect(screen.getByText('Nom du client')).toBeInTheDocument()
      expect(screen.getByText('Enregistrer les modifications')).toBeInTheDocument()
      expect(screen.getByText('Annuler')).toBeInTheDocument()
      expect(screen.getByText('Pays')).toBeInTheDocument()
    })

    it('still renders English', () => {
      renderWithProviders(
        <ProfileForm
          initialValues={baseValues}
          isSaving={false}
          onSubmit={vi.fn()}
          onCancel={vi.fn()}
        />,
        'en',
      )
      expect(screen.getByText('Customer Name')).toBeInTheDocument()
      expect(screen.getByText('Save Changes')).toBeInTheDocument()
      expect(screen.getByText('Cancel')).toBeInTheDocument()
    })
  })

  describe('AddressFormDialog (add mode)', () => {
    it('renders French title, fields and buttons', () => {
      i18n.changeLanguage('fr')
      render(
        <AddressFormDialog
          address={null}
          addressCount={0}
          isSubmitting={false}
          onSubmit={vi.fn()}
          onClose={vi.fn()}
        />
      )
      expect(screen.getByText('Ajouter une adresse')).toBeInTheDocument()
      expect(screen.getByText('Enregistrer l’adresse')).toBeInTheDocument()
      expect(screen.getByText('Annuler')).toBeInTheDocument()
      expect(screen.getByText('Prénom')).toBeInTheDocument()
      expect(screen.getByText('Ville')).toBeInTheDocument()
    })

    it('still renders English', () => {
      i18n.changeLanguage('en')
      render(
        <AddressFormDialog
          address={null}
          addressCount={0}
          isSubmitting={false}
          onSubmit={vi.fn()}
          onClose={vi.fn()}
        />
      )
      expect(screen.getByText('Add Address')).toBeInTheDocument()
      expect(screen.getByText('Save Address')).toBeInTheDocument()
      expect(screen.getByText('Cancel')).toBeInTheDocument()
      expect(screen.getByText('First Name')).toBeInTheDocument()
      expect(screen.getByText('City')).toBeInTheDocument()
    })
  })

  describe('AddressCard', () => {
    it('renders French default badge and actions', () => {
      i18n.changeLanguage('fr')
      render(
        <AddressCard
          address={address}
          isPending={false}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onSetDefault={vi.fn()}
        />
      )
      expect(screen.getByText('Par défaut')).toBeInTheDocument()
      expect(screen.getByText('Modifier')).toBeInTheDocument()
      expect(screen.getByText('Supprimer')).toBeInTheDocument()
    })

    it('still renders English', () => {
      i18n.changeLanguage('en')
      render(
        <AddressCard
          address={address}
          isPending={false}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onSetDefault={vi.fn()}
        />
      )
      expect(screen.getByText('Default')).toBeInTheDocument()
      expect(screen.getByText('Edit')).toBeInTheDocument()
      expect(screen.getByText('Delete')).toBeInTheDocument()
    })
  })

  describe('DeleteAddressDialog', () => {
    it('renders French title and confirm button', () => {
      i18n.changeLanguage('fr')
      render(
        <DeleteAddressDialog
          address={address}
          isDeleting={false}
          onConfirm={vi.fn()}
          onClose={vi.fn()}
        />
      )
      expect(screen.getByText('Supprimer l’adresse ?')).toBeInTheDocument()
      expect(screen.getByText('Supprimer l’adresse')).toBeInTheDocument()
      expect(screen.getByText('Annuler')).toBeInTheDocument()
    })

    it('still renders English', () => {
      i18n.changeLanguage('en')
      render(
        <DeleteAddressDialog
          address={address}
          isDeleting={false}
          onConfirm={vi.fn()}
          onClose={vi.fn()}
        />
      )
      expect(screen.getByText('Delete address?')).toBeInTheDocument()
      expect(screen.getByText('Delete Address')).toBeInTheDocument()
      expect(screen.getByText('Cancel')).toBeInTheDocument()
    })
  })
})
