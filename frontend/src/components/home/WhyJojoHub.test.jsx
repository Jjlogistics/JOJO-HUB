import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import WhyJojoHub from './WhyJojoHub'

function renderWhyJojoHub() {
  return render(
    <I18nextProvider i18n={i18n}>
      <WhyJojoHub />
    </I18nextProvider>,
  )
}

describe('WhyJojoHub', () => {
  it('renders the why JOJO HUB section heading and benefits', () => {
    renderWhyJojoHub()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.whyJojoHubTitle') }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(i18n.t('home.benefitSomethingForEveryone')),
    ).toBeInTheDocument()
    expect(
      screen.getByText(i18n.t('home.benefitPersonalizationMadeSpecial')),
    ).toBeInTheDocument()
    expect(
      screen.getByText(i18n.t('home.benefitSpecialDeliveryOptions')),
    ).toBeInTheDocument()
  })

  it('renders the benefits as a list with icons', () => {
    renderWhyJojoHub()

    const list = screen.getByRole('list')
    expect(list).toBeInTheDocument()
    expect(list.querySelectorAll('article')).toHaveLength(6)
  })

  it('displays each benefit description', () => {
    renderWhyJojoHub()

    expect(
      screen.getByText(i18n.t('home.benefitWorldwideMarketplaceDesc')),
    ).toBeInTheDocument()
    expect(
      screen.getByText(i18n.t('home.benefitGrowingMarketplaceDesc')),
    ).toBeInTheDocument()
  })
})
