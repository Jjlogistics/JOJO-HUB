import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import CategoryCard from './CategoryCard'
import { products } from '../../data/products'

const teddyBear = { id: 'teddy-bear', name: 'Teddy Bear', slug: 'teddy-bear' }
const shoes = { id: 'shoes', name: 'Shoes', slug: 'shoes' }
const teddyProducts = products.filter((p) => p.categorySlug === 'teddy-bear')

function altFor(category) {
  return `${i18n.t(`home.${category.slug.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())}`)} ${i18n.t('home.gifts')}`
}

function renderCard(category, categoryProducts) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <CategoryCard category={category} categoryProducts={categoryProducts} />
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('CategoryCard', () => {
  it('links to the shop filtered by the category slug', () => {
    renderCard(teddyBear, teddyProducts)

    expect(
      screen.getByRole('link', { name: i18n.t('home.shopCategory', { category: i18n.t('home.teddyBear') }) }),
    ).toHaveAttribute('href', '/shop?category=teddy-bear')
  })

  it('displays the translated category name', () => {
    renderCard(teddyBear, teddyProducts)

    expect(screen.getByText(i18n.t('home.teddyBear'))).toBeInTheDocument()
  })

  it('uses an accessible image description for the category', () => {
    renderCard(teddyBear, teddyProducts)

    const images = screen.getAllByRole('img', { name: altFor(teddyBear) })
    expect(images.length).toBeGreaterThan(0)
    expect(images.some((el) => el.tagName === 'IMG')).toBe(true)
  })

  it('renders an accessible placeholder when the category has no product image', () => {
    renderCard(shoes, [])

    const placeholder = document.querySelector('.category-placeholder--shoes')
    expect(placeholder).not.toBeNull()
    expect(placeholder).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByAltText(altFor(shoes))).toBeNull()
  })
})
