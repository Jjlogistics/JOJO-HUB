import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import CurrencyNotice from './CurrencyNotice'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { EMPTY_RATE_TABLE } from '../../utils/currency'

const CURRENCY_STORAGE_KEY = 'jojohub.currency'

const freshRates = {
  rates: { USD: 1500, EUR: 1650 },
  updatedAt: Date.now(),
  source: 'test-source',
}

const staleRates = {
  rates: { USD: 1500 },
  updatedAt: Date.now() - 25 * 60 * 60 * 1000,
  source: 'test-source',
}

function renderNotice({ sourceCurrency, loadRates, displayCurrency } = {}) {
  if (displayCurrency) {
    window.localStorage.setItem(
      CURRENCY_STORAGE_KEY,
      displayCurrency,
    )
  }
  return render(
    <AuthProvider>
      <CurrencyProvider loadRates={loadRates}>
        <CurrencyNotice sourceCurrency={sourceCurrency} />
      </CurrencyProvider>
    </AuthProvider>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
})

describe('CurrencyNotice', () => {
  it('renders nothing when the source matches the display currency', () => {
    const { container } = renderNotice({ sourceCurrency: 'NGN' })
    expect(container).toBeEmptyDOMElement()
  })

  it('explains that prices are shown in the source currency when rates are unavailable', async () => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'NGN')
    renderNotice({ sourceCurrency: 'USD', loadRates: async () => ({ ...EMPTY_RATE_TABLE }) })
    await waitFor(() =>
      expect(
        screen.getByText(
          /Prices are shown in USD because verified exchange rates to NGN are not yet available/,
        ),
      ).toBeInTheDocument(),
    )
  })

  it('renders nothing when fresh verified rates exist', async () => {
    const { container } = renderNotice({
      sourceCurrency: 'USD',
      loadRates: async () => freshRates,
    })
    // The rate table loads asynchronously; the notice is
    // only removed once the fresh rates arrive.
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it('flags stale rates while still allowing conversion', async () => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'NGN')
    renderNotice({
      sourceCurrency: 'USD',
      loadRates: async () => staleRates,
    })
    await waitFor(() =>
      expect(
        screen.getByText(
          /Prices in NGN use exchange rates that may be out of date/,
        ),
      ).toBeInTheDocument(),
    )
  })

  it('explains unavailable conversion into the selected display currency', async () => {
    // Display EUR, but only a USD rate exists, so the
    // NGN source amount cannot be shown in EUR.
    renderNotice({
      sourceCurrency: 'NGN',
      displayCurrency: 'EUR',
      loadRates: async () => ({
        rates: { USD: 1500 },
        updatedAt: Date.now(),
        source: 'test-source',
      }),
    })
    await waitFor(() =>
      expect(
        screen.getByText(
          /Prices are shown in NGN because verified exchange rates to EUR are not yet available/,
        ),
      ).toBeInTheDocument(),
    )
  })
})
