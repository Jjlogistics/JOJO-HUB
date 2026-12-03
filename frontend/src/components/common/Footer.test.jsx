import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import Footer from './Footer'

describe('Footer', () => {
  it('links only to implemented destinations and avoids unsupported service claims', () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    )

    const footer = screen.getByRole('contentinfo')
    const destinations = within(footer).getAllByRole('link').map((link) => link.getAttribute('href'))
    const implementedRoutes = new Set([
      '/',
      '/shop',
      '/categories',
      '/shop?category=teddy-bear',
      '/shop?category=accessories',
      '/shop?category=hand-bags',
      '/shop?category=cloth',
      '/shop?category=mug',
      '/shop?category=letter',
      '/contact',
      '/how-it-works',
      '/special-delivery',
      '/login',
      '/account',
      '/account/orders',
      '/wishlist',
      '/about',
      '/terms',
    ])

    expect(destinations.every((destination) => implementedRoutes.has(destination))).toBe(true)
    expect(footer).toHaveTextContent('Purchases and payment processing are not available yet.')
    expect(footer).not.toHaveTextContent(/free shipping|encrypted payments|30-day return|newsletter/i)
  })
})
