import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import HeroMedia from './HeroMedia'

describe('HeroMedia', () => {
  it('renders the hero image with an accessible description', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <HeroMedia />
      </I18nextProvider>,
    )

    const image = screen.getByAltText(i18n.t('home.heroImageAlt'))
    expect(image).toBeInTheDocument()
    expect(image).toHaveAttribute('src', '/hero-desktop.svg')
  })

  it('provides a mobile source image for responsive layouts', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <HeroMedia />
      </I18nextProvider>,
    )

    const source = document.querySelector('source')
    expect(source).toHaveAttribute('srcset', '/hero-mobile.svg')
  })

  it('marks the hero image as eager-loaded for above-the-fold rendering', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <HeroMedia />
      </I18nextProvider>,
    )

    const image = screen.getByAltText(i18n.t('home.heroImageAlt'))
    expect(image).toHaveAttribute('loading', 'eager')
    expect(image).toHaveAttribute('fetchpriority', 'high')
  })
})
