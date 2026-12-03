import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import FeaturedCategories from './FeaturedCategories'
import { AppProvider } from '../../context/AppProvider'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { EMPTY_RATE_TABLE } from '../../utils/currency'

function renderFeaturedCategories() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <AppProvider>
          <AuthProvider>
            <CurrencyProvider loadRates={async () => ({ ...EMPTY_RATE_TABLE })}>
              <FeaturedCategories />
            </CurrencyProvider>
          </AuthProvider>
        </AppProvider>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('FeaturedCategories', () => {
  it('renders the category section heading and supporting text', () => {
    renderFeaturedCategories()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.categoriesTitle') }),
    ).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.categoriesText'))).toBeInTheDocument()
  })

  it('renders only categories that have products in the catalog', () => {
    renderFeaturedCategories()

    expect(
      screen.getByRole('link', { name: i18n.t('home.shopCategory', { category: i18n.t('home.teddyBear') }) }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: i18n.t('home.shopCategory', { category: i18n.t('home.accessories') }) }),
    ).toBeInTheDocument()
  })

  it('links each category card to the shop filtered by category', () => {
    renderFeaturedCategories()

    const link = screen.getByRole('link', { name: i18n.t('home.shopCategory', { category: i18n.t('home.teddyBear') }) })
    expect(link).toHaveAttribute('href', '/shop?category=teddy-bear')
  })

  it('uses an image alt text that describes the category', () => {
    renderFeaturedCategories()

    const images = screen.getAllByRole('img', { name: /teddy bear.*gifts/i })
    expect(images.length).toBeGreaterThan(0)
    expect(images.some(el => el.tagName === 'IMG')).toBe(true)
  })
})
