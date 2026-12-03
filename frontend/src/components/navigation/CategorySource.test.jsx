import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import MobileNavigation from './MobileNavigation'
import Footer from '../common/Footer'
import Categories from '../../pages/Categories'
import { categories as staticCategories } from '../../data/categories'

vi.mock('react-i18next', () => ({
  I18nextProvider: ({ children }) => children,
  useTranslation: () => ({
    t: (key, options) => (options?.defaultValue !== undefined ? options.defaultValue : key),
  }),
}))

// The snapshot hook is mocked per test; the rest of the module is real.
vi.mock('../../data/products', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useCatalogSnapshot: vi.fn(),
    retryCatalogLoad: vi.fn(),
  }
})

import { products, useCatalogSnapshot } from '../../data/products'

/**
 * A local catalog (development/staging) publishes products but no
 * category list, because the category taxonomy is static application data.
 * Every customer-facing category surface must therefore fall back to the
 * static taxonomy instead of the empty snapshot list.
 */
const localSnapshot = {
  products,
  categories: [],
  status: 'ready',
  message: '',
  source: 'development',
}

const apiSnapshot = {
  products: [
    { id: 'p1', slug: 'api-product', name: 'API Product', categorySlug: 'api-only' },
  ],
  categories: [{ id: 'api-only', slug: 'api-only', name: 'API Only' }],
  status: 'ready',
  message: '',
  source: 'mongo-api',
}

function expectedSlugsWithProducts() {
  return staticCategories
    .filter((category) => products.some((product) => product.categorySlug === category.slug))
    .map((category) => category.slug)
}

beforeEach(() => {
  useCatalogSnapshot.mockReturnValue(localSnapshot)
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('catalog category source fallback', () => {
  it('mobile navigation lists static categories for a non-API catalog', () => {
    render(
      <MemoryRouter>
        <MobileNavigation isOpen onClose={() => {}} />
      </MemoryRouter>,
    )

    const panel = screen.getByRole('dialog', { name: 'header.navigationMenu' })
    const hrefs = within(panel)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
      .filter((href) => href?.startsWith('/shop?category='))

    expect(hrefs.length).toBe(expectedSlugsWithProducts().length)
    expectedSlugsWithProducts().forEach((slug) => {
      expect(hrefs).toContain(`/shop?category=${slug}`)
    })
  })

  it('footer lists static categories for a non-API catalog', () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    )

    const footer = screen.getByRole('contentinfo')
    const hrefs = within(footer)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
      .filter((href) => href?.startsWith('/shop?category='))

    expect(hrefs.length).toBe(expectedSlugsWithProducts().length)
    expectedSlugsWithProducts().forEach((slug) => {
      expect(hrefs).toContain(`/shop?category=${slug}`)
    })
  })

  it('categories page renders static categories for a non-API catalog', () => {
    render(
      <MemoryRouter>
        <Categories />
      </MemoryRouter>,
    )

    const categoryLinks = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
      .filter((href) => href?.startsWith('/shop?category='))

    expect(categoryLinks.length).toBe(expectedSlugsWithProducts().length)
    expectedSlugsWithProducts().forEach((slug) => {
      expect(categoryLinks).toContain(`/shop?category=${slug}`)
    })
  })

  it('mobile navigation still prefers the API category list when the catalog is API-sourced', () => {
    useCatalogSnapshot.mockReturnValue(apiSnapshot)

    render(
      <MemoryRouter>
        <MobileNavigation isOpen onClose={() => {}} />
      </MemoryRouter>,
    )

    const panel = screen.getByRole('dialog', { name: 'header.navigationMenu' })
    const hrefs = within(panel)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
      .filter((href) => href?.startsWith('/shop?category='))

    expect(hrefs).toEqual(['/shop?category=api-only'])
  })

  it('footer still prefers the API category list when the catalog is API-sourced', () => {
    useCatalogSnapshot.mockReturnValue(apiSnapshot)

    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    )

    const footer = screen.getByRole('contentinfo')
    const hrefs = within(footer)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
      .filter((href) => href?.startsWith('/shop?category='))

    expect(hrefs).toEqual(['/shop?category=api-only'])
  })
})