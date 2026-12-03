import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi, afterEach } from 'vitest'
import AccountSettings from './AccountSettings'
import { LanguageProvider } from '../context/LanguageProvider'
import { CurrencyProvider } from '../context/CurrencyProvider'
import { AuthProvider } from '../context/AuthProvider'
import i18n from '../i18n'

const navigate = vi.hoisted(() => vi.fn())

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useNavigate: () => navigate,
  }
})

function renderAccountSettings() {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <AuthProvider>
          <CurrencyProvider>
            <AccountSettings />
          </CurrencyProvider>
        </AuthProvider>
      </LanguageProvider>
    </MemoryRouter>,
  )
}

afterEach(() => {
  window.localStorage.removeItem('jojohub.language')
  i18n.changeLanguage('en')
})

describe('AccountSettings language selector', () => {
  it('defaults to English when no language preference is saved', () => {
    renderAccountSettings()

    const languageLabel = i18n.t('language.label')
    const languageSelect = screen.getByRole('combobox', { name: languageLabel })
    expect(languageSelect).toHaveValue('en')
  })

  it('restores a saved French language preference', () => {
    // Simulate a saved French preference in localStorage
    window.localStorage.setItem('jojohub.language', 'fr')

    renderAccountSettings()

    const languageLabel = i18n.t('language.label')
    const languageSelect = screen.getByRole('combobox', { name: languageLabel })
    expect(languageSelect).toHaveValue('fr')
    expect(screen.getByRole('heading', { name: 'Paramètres' })).toBeInTheDocument()
  })

  it('updates the language when a different option is selected', async () => {
    renderAccountSettings()

    const languageLabel = i18n.t('language.label')
    const languageSelect = screen.getByRole('combobox', { name: languageLabel })
    const currencySelect = screen.getByLabelText('Display currency')
    const selectedCurrency = currencySelect.value
    await userEvent.selectOptions(languageSelect, 'fr')

    expect(languageSelect).toHaveValue('fr')
    expect(screen.getByRole('heading', { name: 'Paramètres' })).toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute('lang', 'fr')
    expect(screen.getByLabelText('Devise d’affichage')).toHaveValue(selectedCurrency)
  })

  it('persists the selected language in localStorage', async () => {
    renderAccountSettings()

    const languageLabel = i18n.t('language.label')
    const languageSelect = screen.getByRole('combobox', { name: languageLabel })
    await userEvent.selectOptions(languageSelect, 'fr')

    expect(window.localStorage.getItem('jojohub.language')).toBe('fr')
  })

  it('has an accessible label for the language selector', () => {
    renderAccountSettings()

    const languageLabel = i18n.t('language.label')
    const languageSelect = screen.getByRole('combobox', { name: languageLabel })
    expect(languageSelect).toBeInTheDocument()
  })

  it('falls back to English for an unsupported saved locale', () => {
    window.localStorage.setItem('jojohub.language', 'es')

    renderAccountSettings()

    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Language' })).toHaveValue('en')
  })
})