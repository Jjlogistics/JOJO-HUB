import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import CategoryGrid from './CategoryGrid'

const categories = [
  { id: 'teddy-bear', name: 'Teddy Bear', slug: 'teddy-bear' },
  { id: 'mug', name: 'Mug', slug: 'mug' },
]
const products = [
  { id: 'p-1', slug: 'classic-teddy-bear', categorySlug: 'teddy-bear', image: '/products/teddy.svg' },
]

function renderGrid(categoriesList, productsList) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <CategoryGrid categories={categoriesList} products={productsList} />
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('CategoryGrid', () => {
  it('renders a list with one item per category', () => {
    renderGrid(categories, products)

    const grid = screen.getByRole('list')
    expect(grid).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').length).toBe(2)
  })

  it('renders a link for each category', () => {
    renderGrid(categories, products)

    expect(
      screen.getByRole('link', { name: i18n.t('home.shopCategory', { category: i18n.t('home.teddyBear') }) }),
    ).toHaveAttribute('href', '/shop?category=teddy-bear')
    expect(
      screen.getByRole('link', { name: i18n.t('home.shopCategory', { category: i18n.t('home.mug') }) }),
    ).toHaveAttribute('href', '/shop?category=mug')
  })

  it('passes only products matching the category slug to each card', () => {
    renderGrid(categories, products)

    const images = screen.getAllByRole('img', { name: /teddy bear.*gifts/i })
    expect(images.length).toBeGreaterThan(0)
    expect(images.some((el) => el.tagName === 'IMG')).toBe(true)
  })
})
