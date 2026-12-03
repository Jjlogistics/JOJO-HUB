import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import i18n from '../../i18n'
import SpecialDelivery from './SpecialDelivery'
import { AppProvider } from '../../context/AppProvider'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { EMPTY_RATE_TABLE } from '../../utils/currency'

function renderSpecialDelivery(locale = 'en') {
  i18n.changeLanguage(locale)
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <AppProvider>
          <AuthProvider>
            <CurrencyProvider loadRates={async () => ({ ...EMPTY_RATE_TABLE })}>
              <SpecialDelivery />
            </CurrencyProvider>
          </AuthProvider>
        </AppProvider>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

beforeEach(() => {
  i18n.changeLanguage('en')
})

afterEach(() => {
  i18n.changeLanguage('en')
})

describe('SpecialDelivery', () => {
  it('renders the special delivery heading and eligible-destination guidance in English', () => {
    renderSpecialDelivery()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.specialDeliveryTitle') }),
    ).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.specialDeliveryText'))).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: i18n.t('home.specialDeliveryCta') }),
    ).toHaveAttribute('href', '/special-delivery')
  })

  it('renders each special delivery option with countries and delivery estimate in English', () => {
    renderSpecialDelivery()

    const flowers = screen.getByRole('link', {
      name: /Fresh Flowers/,
    })
    expect(flowers).toHaveAttribute('href', '/special-delivery')
    expect(within(flowers).getByText('Fresh Flowers')).toBeInTheDocument()
    expect(within(flowers).getByText('USA & Canada')).toBeInTheDocument()
    expect(within(flowers).getByText('Same day / Next day')).toBeInTheDocument()

    const cake = screen.getByRole('link', { name: /Cake/ })
    expect(cake).toBeInTheDocument()
    expect(within(cake).getByText('Cake')).toBeInTheDocument()
    expect(within(cake).getByText('USA & Canada')).toBeInTheDocument()
    expect(within(cake).getByText('2–4 days')).toBeInTheDocument()
  })

  it('only advertises USA and Canada for special delivery in English', () => {
    renderSpecialDelivery()

    expect(screen.getAllByText('USA & Canada').length).toBe(4)
    expect(screen.queryByText(/Nigeria/)).not.toBeInTheDocument()
  })

  it('exposes image alt text describing each delivery option', () => {
    renderSpecialDelivery()

    expect(
      screen.getByAltText('Fresh flower bouquet with roses and seasonal blooms'),
    ).toBeInTheDocument()
    expect(screen.getByAltText('Decorated celebration cake with frosting')).toBeInTheDocument()
  })

  it('renders the special delivery heading and eligible-destination guidance in French', () => {
    renderSpecialDelivery('fr')

    expect(
      screen.getByRole('heading', { name: i18n.t('home.specialDeliveryTitle') }),
    ).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.specialDeliveryText'))).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: i18n.t('home.specialDeliveryCta') }),
    ).toHaveAttribute('href', '/special-delivery')
  })

  it('renders each special delivery option with countries and delivery estimate in French', () => {
    renderSpecialDelivery('fr')

    const flowers = screen.getByRole('link', {
      name: /Fleurs fraîches/,
    })
    expect(flowers).toHaveAttribute('href', '/special-delivery')
    expect(within(flowers).getByText('Fleurs fraîches')).toBeInTheDocument()
    expect(within(flowers).getByText('États-Unis & Canada')).toBeInTheDocument()
    expect(
      within(flowers).getAllByText('Livraison le jour même / le lendemain'),
    ).toHaveLength(2)

    const cake = screen.getByRole('link', { name: /Gâteau/ })
    expect(cake).toBeInTheDocument()
    expect(within(cake).getByText('Gâteau')).toBeInTheDocument()
    expect(within(cake).getByText('États-Unis & Canada')).toBeInTheDocument()
    expect(
      within(cake).getAllByText('2–4 jours'),
    ).toHaveLength(2)
  })

  it('only advertises USA and Canada for special delivery in French', () => {
    renderSpecialDelivery('fr')

    expect(screen.getAllByText('États-Unis & Canada').length).toBe(4)
    expect(screen.queryByText(/Nigeria/)).not.toBeInTheDocument()
  })
})
