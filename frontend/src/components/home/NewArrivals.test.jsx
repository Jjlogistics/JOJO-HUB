import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import NewArrivals from './NewArrivals'
import { products } from '../../data/products'
import { AppProvider } from '../../context/AppProvider'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { EMPTY_RATE_TABLE } from '../../utils/currency'

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function renderNewArrivals() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <AppProvider>
          <AuthProvider>
            <CurrencyProvider loadRates={async () => ({ ...EMPTY_RATE_TABLE })}>
              <NewArrivals />
            </CurrencyProvider>
          </AuthProvider>
        </AppProvider>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('NewArrivals', () => {
  it('renders the new arrivals heading and supporting text', () => {
    renderNewArrivals()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.newArrivalsTitle') }),
    ).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.newArrivalsText'))).toBeInTheDocument()
  })

  it('renders a product card for each of the first eight catalog products', () => {
    renderNewArrivals()

    const visible = products.slice(0, 8)
    visible.forEach((product) => {
      // The link name contains the product name plus a visually hidden
      // description, so the accessible name starts with the product name
      // rather than replacing the visible text.
      expect(
        screen.getByRole('link', { name: new RegExp(escapeRegExp(product.name)) }),
      ).toHaveAttribute('href', `/product/${product.slug}`)
    })
  })

  it('links the view all control to the shop page', () => {
    renderNewArrivals()

    expect(
      screen.getByRole('link', { name: i18n.t('home.newArrivalsViewAll') }),
    ).toHaveAttribute('href', '/shop')
  })
})
