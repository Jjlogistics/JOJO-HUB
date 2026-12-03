import { render, screen } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import i18n from '../i18n'
import NotFound from './NotFound'

function renderWithLocale(locale) {
  i18n.changeLanguage(locale)
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <NotFound />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

beforeEach(() => {
  i18n.changeLanguage('en')
})

afterEach(() => {
  i18n.changeLanguage('en')
})

describe('NotFound', () => {
  it('explains the page does not exist and offers navigation in English', () => {
    renderWithLocale('en')
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /page not found/i,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /back to home/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /browse the shop/i }),
    ).toBeInTheDocument()
    expect(screen.getByText(/does not exist or may have moved/i)).toBeInTheDocument()
  })

  it('renders not-found page in French', () => {
    renderWithLocale('fr')
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /page introuvable/i,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /retour à l’accueil/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /parcourir la boutique/i }),
    ).toBeInTheDocument()
    expect(screen.getByText(/n’existe pas ou a été déplacée/i)).toBeInTheDocument()
  })
})
