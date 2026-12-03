import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import i18n from '../../i18n'
import SpecialDeliveryCard from './SpecialDeliveryCard'

const option = {
  id: 'fresh-flowers',
  name: 'Fresh Flowers',
  slug: 'fresh-flowers',
  deliveryTime: 'Same day / Next day',
  countries: ['USA', 'Canada'],
  description: 'Hand-arranged bouquets delivered fresh to their door.',
  route: '/special-delivery',
  visual: '/special-delivery/flowers.svg',
  alt: 'Fresh flower bouquet with roses and seasonal blooms',
  badge: 'Same / Next Day',
}

function renderCard(option, locale = 'en') {
  i18n.changeLanguage(locale)
  return render(
    <MemoryRouter>
      <SpecialDeliveryCard option={option} />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  i18n.changeLanguage('en')
})

afterEach(() => {
  i18n.changeLanguage('en')
})

describe('SpecialDeliveryCard', () => {
  it('renders the delivery option name, description, and route in English', () => {
    renderCard(option)

    expect(screen.getByText('Fresh Flowers')).toBeInTheDocument()
    expect(screen.getByText(option.description)).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/special-delivery')
  })

  it('renders the delivery time and countries metadata in English', () => {
    renderCard(option)

    expect(screen.getByText('Same day / Next day')).toBeInTheDocument()
    expect(screen.getByText('USA & Canada')).toBeInTheDocument()
  })

  it('renders the badge with the delivery speed in English', () => {
    renderCard(option)

    expect(screen.getByText('Same / Next Day')).toBeInTheDocument()
  })

  it('provides an accessible image description', () => {
    renderCard(option)

    const image = screen.getByAltText(option.alt)
    expect(image).toBeInTheDocument()
    expect(image).toHaveAttribute('src', '/special-delivery/flowers.svg')
  })

  it('renders the delivery option name, description, and route in French', () => {
    renderCard(option, 'fr')

    expect(screen.getByText('Fleurs fraîches')).toBeInTheDocument()
    expect(screen.getByText('Bouquets faits main, livrés frais à domicile.')).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/special-delivery')
  })

  it('renders the delivery time and countries metadata in French', () => {
    renderCard(option, 'fr')

    const card = screen.getByRole('article')
    expect(card).toBeInTheDocument()
    expect(
      screen.getByText('États-Unis & Canada'),
    ).toBeInTheDocument()
    expect(
      screen.getAllByText('Livraison le jour même / le lendemain'),
    ).toHaveLength(2)
  })

  it('renders the badge with the delivery speed in French', () => {
    renderCard(option, 'fr')

    const card = screen.getByRole('article')
    expect(card).toBeInTheDocument()
    const badge = card.querySelector('.special-delivery-badge')
    expect(badge).not.toBeNull()
    expect(badge?.textContent).toBe('Livraison le jour même / le lendemain')
  })
})
