import { render, screen } from '@testing-library/react'
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import i18n from '../../i18n'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import ProductPersonalization from '../product/ProductPersonalization'
import CheckoutAuthGate from './CheckoutAuthGate'

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: { uid: 'customer-1' } }),
}))

function renderWithProviders(ui, locale = 'en') {
  i18n.changeLanguage(locale)
  return render(
    <HelmetProvider>
      <MemoryRouter>{ui}</MemoryRouter>
    </HelmetProvider>,
  )
}

describe('ProductPersonalization French localization regression', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    i18n.changeLanguage('en')
  })

  it('renders personalization labels in French', () => {
    renderWithProviders(
      <ProductPersonalization
        personalization={{
          enabled: true,
          fields: [
            { id: 'message', label: 'Personal message', type: 'text', required: true, maxLength: 200 },
          ],
        }}
        deliveryOption={{ senderNameRequired: true, noteOptional: true, noteMaxWords: 30 }}
        values={{ message: '' }}
        files={{}}
        senderName=""
        giftNote=""
        errors={{}}
        onFieldChange={vi.fn()}
        onFileChange={vi.fn()}
        onFileRemove={vi.fn()}
        onSenderNameChange={vi.fn()}
        onGiftNoteChange={vi.fn()}
      />,
      'fr',
    )
    expect(screen.getByText('Personnalisation')).toBeInTheDocument()
    expect(screen.getByText('Nom de l’expéditeur')).toBeInTheDocument()
    expect(screen.getByText('Message cadeau (facultatif)')).toBeInTheDocument()
  })

  it('renders personalization labels in English', () => {
    renderWithProviders(
      <ProductPersonalization
        personalization={{
          enabled: true,
          fields: [
            { id: 'message', label: 'Personal message', type: 'text', required: true, maxLength: 200 },
          ],
        }}
        deliveryOption={{ senderNameRequired: true, noteOptional: true, noteMaxWords: 30 }}
        values={{ message: '' }}
        files={{}}
        senderName=""
        giftNote=""
        errors={{}}
        onFieldChange={vi.fn()}
        onFileChange={vi.fn()}
        onFileRemove={vi.fn()}
        onSenderNameChange={vi.fn()}
        onGiftNoteChange={vi.fn()}
      />,
      'en',
    )
    expect(screen.getByText('Personalization')).toBeInTheDocument()
    expect(screen.getByText('Sender name')).toBeInTheDocument()
    expect(screen.getByText('Gift note (optional)')).toBeInTheDocument()
  })
})

describe('CheckoutAuthGate French localization regression', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    i18n.changeLanguage('en')
  })

  it('renders auth gate in French', () => {
    renderWithProviders(<CheckoutAuthGate redirect="/checkout" cartCount={2} />, 'fr')
    expect(screen.getByText('Se connecter pour continuer')).toBeInTheDocument()
    expect(screen.getByText('Se connecter')).toBeInTheDocument()
    expect(screen.getByText('Créer un compte')).toBeInTheDocument()
    expect(screen.getByText(/Votre panier \(2 articles\)/)).toBeInTheDocument()
  })

  it('renders auth gate in English', () => {
    renderWithProviders(<CheckoutAuthGate redirect="/checkout" cartCount={2} />, 'en')
    expect(screen.getByText('Sign in to continue')).toBeInTheDocument()
    expect(screen.getByText('Sign In')).toBeInTheDocument()
    expect(screen.getByText('Create Account')).toBeInTheDocument()
    expect(screen.getByText(/Your cart \(2 items\)/)).toBeInTheDocument()
  })
})
