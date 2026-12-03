import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import FinalCTA from './FinalCTA'

function renderFinalCTA() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <FinalCTA />
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('FinalCTA', () => {
  it('renders the final CTA section heading and text', () => {
    renderFinalCTA()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.finalCtaTitle') }),
    ).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.finalCtaText'))).toBeInTheDocument()
  })

  it('links the primary call to action to the shop page', () => {
    renderFinalCTA()

    expect(
      screen.getByRole('link', { name: i18n.t('home.finalCtaShopNow') }),
    ).toHaveAttribute('href', '/shop')
  })

  it('links the secondary call to action to the categories page', () => {
    renderFinalCTA()

    expect(
      screen.getByRole('link', { name: i18n.t('home.finalCtaExploreCategories') }),
    ).toHaveAttribute('href', '/categories')
  })
})
