import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import PersonalizedProducts from './PersonalizedProducts'
import { getPersonalizedProducts } from '../../data/products'
import { AppProvider } from '../../context/AppProvider'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { EMPTY_RATE_TABLE } from '../../utils/currency'

function renderPersonalizedProducts() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <AppProvider>
          <AuthProvider>
            <CurrencyProvider loadRates={async () => ({ ...EMPTY_RATE_TABLE })}>
              <PersonalizedProducts />
            </CurrencyProvider>
          </AuthProvider>
        </AppProvider>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('PersonalizedProducts', () => {
  it('renders the personalization heading and supported customization options', () => {
    renderPersonalizedProducts()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.personalizedTitle') }),
    ).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.personalizedFeaturePhotos'))).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.personalizedFeatureNames'))).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.personalizedFeatureMessages'))).toBeInTheDocument()
  })

  it('links to the mug category from the personalization call to action', () => {
    renderPersonalizedProducts()

    expect(
      screen.getByRole('link', { name: i18n.t('home.personalizedCta') }),
    ).toHaveAttribute('href', '/shop?category=mug')
  })

  it('renders a card for every product with personalization enabled', () => {
    renderPersonalizedProducts()

    const personalized = getPersonalizedProducts(4)
    expect(personalized.length).toBeGreaterThan(0)
    personalized.forEach((product) => {
      expect(
        screen.getByRole('link', { name: new RegExp(product.name) }),
      ).toHaveAttribute('href', `/product/${product.slug}`)
    })
  })

  it('does not show the empty state while personalized products exist', () => {
    renderPersonalizedProducts()

    expect(
      screen.queryByRole('heading', { name: i18n.t('home.personalizedEmptyTitle') }),
    ).not.toBeInTheDocument()
  })
})
