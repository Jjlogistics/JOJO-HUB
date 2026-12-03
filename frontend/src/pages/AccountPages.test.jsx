import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import AccountEmptyPage from './AccountEmptyPage'
import AccountSettings from './AccountSettings'
import { CurrencyContext } from '../context/currencyContext'
import { LanguageContext } from '../context/languageContext'

// Mock react-i18next
vi.mock('react-i18next', () => ({
  I18nextProvider: ({ children }) => children,
  useTranslation: () => ({
    t: (key) => {
      const en = {
        'language.title': 'Language',
        'language.label': 'Display language',
        'language.english': 'English',
        'language.french': 'French',
        'account.settings': 'Settings',
        'account.settingsDescription': 'Manage your display preferences and account settings.',
        'account.currencyPreference': 'Currency preference',
        'account.displayCurrency': 'Display currency',
        'account.currencySaving': 'Saving your currency preference to your account…',
        'account.currencySavedLocal': 'Currency preference saved on this device.',
        'account.currencySaved': 'Currency preference saved.',
        'account.currencySaveError': 'This device will use the selected currency, but it could not be saved to your account.',
        'account.ratesAvailable': 'A configured exchange-rate table is available. Product prices still depend on verified catalog data.',
        'account.ratesUnavailable': 'No verified exchange rates are configured. Currency selection is saved as a preference; prices are shown only when available in their source currency.',
        'account.otherSettings': 'Other account settings',
        'account.profileDetails': 'Profile details',
        'account.savedAddresses': 'Saved addresses',
      };
      return en[key] || key;
    }
  }),
  initReactI18next: { type: '3rdParty', init: () => {} }
}))

describe('account empty states', () => {
  it.each([
    ['orders', /does not currently create persistent orders/i],
    ['reviews', /verified-purchase checks are not implemented/i],
  ])('shows no fabricated %s data', (page, limitation) => {
    render(<HelmetProvider><MemoryRouter><AccountEmptyPage page={page} /></MemoryRouter></HelmetProvider>)
    expect(screen.getByRole('heading', { name: page === 'orders' ? /order history is not available/i : /reviews are not available/i })).toBeInTheDocument()
    expect(screen.getByText(limitation)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})

describe('account currency settings', () => {
  it('keeps NGN, USD and EUR selectable without claiming rates exist', async () => {
    const setCurrency = vi.fn()
    const user = userEvent.setup()
    render(
      <HelmetProvider>
        <MemoryRouter>
          <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn() }}>
            <CurrencyContext.Provider value={{ currency: 'NGN', setCurrency, rateStatus: { available: false } }}>
              <AccountSettings />
            </CurrencyContext.Provider>
          </LanguageContext.Provider>
        </MemoryRouter>
      </HelmetProvider>
    )
    const select = screen.getByRole('combobox', { name: /display currency/i })
    expect(select).toHaveDisplayValue(/NGN/)
    expect(screen.getByRole('option', { name: /USD/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /EUR/ })).toBeInTheDocument()
    expect(screen.getByText(/no verified exchange rates are configured/i)).toBeInTheDocument()
    await user.selectOptions(select, 'EUR')
    expect(setCurrency).toHaveBeenCalledWith('EUR')
  })
})