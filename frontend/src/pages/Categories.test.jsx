import { render, screen } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import i18n from '../i18n'
import Categories from './Categories'

const mockCatalogWithProducts = {
  products: [
    { id: 'p1', slug: 'test-flower', name: 'Test Flower', categorySlug: 'flower', image: '/test.svg' },
  ],
  categories: [
    { id: 'c1', slug: 'flower', name: 'Flowers' },
    { id: 'c2', slug: 'teddy-bear', name: 'Teddy Bears' },
  ],
  status: 'ready',
  message: '',
}

const mockCatalogEmpty = {
  products: [],
  categories: [
    { id: 'c1', slug: 'flower', name: 'Flowers' },
    { id: 'c2', slug: 'teddy-bear', name: 'Teddy Bears' },
  ],
  status: 'ready',
  message: '',
}

vi.mock('../data/products', async (importOriginal) => ({
  // Categories also reads the eagerly loaded product list to decide which
  // categories have stock, so the real list is kept while the hook is mocked.
  ...(await importOriginal()),
  useCatalogSnapshot: vi.fn(),
  retryCatalogLoad: vi.fn(),
  catalogLoadState: { status: 'ready' },
}))

import { useCatalogSnapshot } from '../data/products'

function renderWithLocale(locale, catalog) {
  i18n.changeLanguage(locale)
  useCatalogSnapshot.mockReturnValue(catalog)
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <Categories />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

beforeEach(() => {
  i18n.changeLanguage('en')
})

afterEach(() => {
  i18n.changeLanguage('en')
  vi.clearAllMocks()
})

describe('Categories', () => {
  it('renders categories that have products in English', () => {
    renderWithLocale('en', mockCatalogWithProducts)

    expect(
      screen.getByRole('heading', { name: 'Shop by category' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Explore the collections currently represented in our catalog.')).toBeInTheDocument()
    expect(screen.getByText('Flowers')).toBeInTheDocument()
    expect(screen.queryByText('Teddy Bears')).not.toBeInTheDocument()
  })

  it('renders categories that have products in French', () => {
    renderWithLocale('fr', mockCatalogWithProducts)

    expect(
      screen.getByRole('heading', { name: 'Acheter par catégorie' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Explorez les collections actuellement présentes dans notre catalogue.')).toBeInTheDocument()
    expect(screen.getByText('Fleurs')).toBeInTheDocument()
    expect(screen.queryByText('Ours en peluche')).not.toBeInTheDocument()
  })

  it('renders empty state when no categories have products', () => {
    renderWithLocale('en', mockCatalogEmpty)

    expect(
      screen.getByRole('heading', { name: 'Shop by category' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Explore the collections currently represented in our catalog.')).toBeInTheDocument()
    expect(screen.queryByText('Flowers')).not.toBeInTheDocument()
    expect(screen.queryByText('Teddy Bears')).not.toBeInTheDocument()
  })
})
