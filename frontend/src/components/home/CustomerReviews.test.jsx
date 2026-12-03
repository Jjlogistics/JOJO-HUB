import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import CustomerReviews from './CustomerReviews'

function renderCustomerReviews() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <CustomerReviews />
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('CustomerReviews', () => {
  it('renders the customer reviews section heading and supporting text', () => {
    renderCustomerReviews()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.customerReviewsTitle') }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(i18n.t('home.customerReviewsText')),
    ).toBeInTheDocument()
  })

  it('renders the empty state when there are no reviews', () => {
    renderCustomerReviews()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.customerReviewsEmptyTitle') }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(i18n.t('home.customerReviewsEmptyDesc')),
    ).toBeInTheDocument()
  })

  it('links the explore shop call to action to the shop page', () => {
    renderCustomerReviews()

    expect(
      screen.getByRole('link', { name: i18n.t('home.customerReviewsExploreShop') }),
    ).toHaveAttribute('href', '/shop')
  })
})
