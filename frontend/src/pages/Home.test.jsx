import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import i18n from '../i18n'
import Home from './Home'
import { AppProvider } from '../context/AppProvider'
import { AuthProvider } from '../context/AuthProvider'
import { CurrencyProvider } from '../context/CurrencyProvider'

function renderHome() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <AppProvider>
          <AuthProvider>
            <CurrencyProvider>
              <Home />
            </CurrencyProvider>
          </AuthProvider>
        </AppProvider>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('Homepage', () => {
  it('renders the hero section with heading and calls to action', () => {
    renderHome()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.heroTitle') }),
    ).toBeInTheDocument()
    const shopLinks = screen.getAllByRole('link', { name: i18n.t('home.shopNow') })
    expect(shopLinks.some((link) => link.getAttribute('href') === '/shop')).toBe(true)
    const categoryLinks = screen.getAllByRole('link', { name: i18n.t('home.exploreCategories') })
    expect(categoryLinks.some((link) => link.getAttribute('href') === '/categories')).toBe(true)
  })

  it('renders the featured categories section', () => {
    renderHome()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.categoriesTitle') }),
    ).toBeInTheDocument()
  })

  it('renders the new arrivals section', () => {
    renderHome()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.newArrivalsTitle') }),
    ).toBeInTheDocument()
  })

  it('renders the best sellers section', () => {
    renderHome()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.bestSellersTitle') }),
    ).toBeInTheDocument()
  })

  it('renders the special delivery section', () => {
    renderHome()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.specialDeliveryTitle') }),
    ).toBeInTheDocument()
  })

  it('renders the personalized products section', () => {
    renderHome()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.personalizedTitle') }),
    ).toBeInTheDocument()
  })

  it('renders the why jojo hub section', () => {
    renderHome()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.whyJojoHubTitle') }),
    ).toBeInTheDocument()
  })

  it('renders the how it works section', () => {
    renderHome()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.howTitle') }),
    ).toBeInTheDocument()
  })

  it('renders the customer reviews section', () => {
    renderHome()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.customerReviewsTitle') }),
    ).toBeInTheDocument()
  })

  it('renders the join us section', () => {
    renderHome()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.joinUsTitle') }),
    ).toBeInTheDocument()
  })

  it('renders the final CTA section', () => {
    renderHome()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.finalCtaTitle') }),
    ).toBeInTheDocument()
  })

  it('renders SEO metadata', () => {
    renderHome()

    const title = document.querySelector('title')
    expect(title).toHaveTextContent(i18n.t('home.seoTitle'))
  })

  it('renders the meta description and omits canonical URL when site URL is unset', () => {
    renderHome()

    const description = document.querySelector('meta[name="description"]')
    expect(description).toHaveAttribute('content', i18n.t('home.seoDescription'))
    // VITE_SITE_URL is unset in the test environment, so no (potentially
    // relative) canonical link should be emitted.
    const canonical = document.querySelector('link[rel="canonical"]')
    expect(canonical).toBeNull()
  })

  it('renders the homepage in French without untranslated English home strings', async () => {
    const enHeroTitle = i18n.t('home.heroTitle')
    const enShopNow = i18n.t('home.shopNow')
    const enCategoriesTitle = i18n.t('home.categoriesTitle')
    await i18n.changeLanguage('fr')
    renderHome()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.heroTitle') }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: i18n.t('home.shopNow') }).length,
    ).toBeGreaterThan(0)
    expect(
      screen.getByRole('heading', { name: i18n.t('home.categoriesTitle') }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: enHeroTitle })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: enShopNow })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: enCategoriesTitle })).not.toBeInTheDocument()
  })
})