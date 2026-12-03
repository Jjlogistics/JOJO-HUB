import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import i18n from '../../i18n'
import { describe, expect, it } from 'vitest'
import Hero from './Hero'

describe('homepage hero', () => {
  it('renders its heading, calls to action, and responsive hero images', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <Hero />
        </MemoryRouter>
      </I18nextProvider>,
    )

    expect(
      screen.getByRole('heading', { name: 'Everything You Love, All in One Place.' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Shop Now' })).toHaveAttribute('href', '/shop')
    expect(screen.getByRole('link', { name: 'Explore Categories' })).toHaveAttribute('href', '/categories')

    const img = screen.getByAltText('Curated selection of gifts including flower bouquet, teddy bear, handbag, shoes, and mug representing JOJO HUB marketplace variety')
    expect(img).toHaveAttribute('src', '/hero-desktop.svg')
    expect(document.querySelector('source')).toHaveAttribute('srcset', '/hero-mobile.svg')
  })
})
