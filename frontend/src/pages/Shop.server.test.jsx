import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Shop from './Shop'

const mocks = vi.hoisted(() => ({
  searchMongoCatalog: vi.fn(),
  useCatalogSnapshot: vi.fn(),
  retryCatalogLoad: vi.fn(),
}))

vi.mock('../services/mongoCatalogService', () => ({
  searchMongoCatalog: mocks.searchMongoCatalog,
}))

vi.mock('../data/products', () => ({
  // Shop also imports the eagerly loaded product list for its availability
  // probe, so the mock must expose it alongside the snapshot hook.
  products: [],
  useCatalogSnapshot: mocks.useCatalogSnapshot,
  retryCatalogLoad: mocks.retryCatalogLoad,
}))

vi.mock('../data/categories', () => ({
  categories: [],
  categorySubcategories: {},
}))

vi.mock('../hooks/useAppState', () => ({
  useWishlist: () => ({ isWishlisted: () => false, toggleWishlist: vi.fn() }),
  useCart: () => ({ addToCart: vi.fn() }),
}))

vi.mock('../hooks/useCurrency', () => ({
  useCurrency: () => ({ formatPrice: (amount) => ({ text: `NGN ${amount}` }) }),
}))

vi.mock('../components/seo/SEO', () => ({ default: () => null }))

function makeProduct(id, overrides = {}) {
  return {
    id,
    slug: id,
    name: `Product ${id}`,
    category: 'Flowers',
    categorySlug: 'flowers',
    subcategory: '',
    image: '/products/test.svg',
    baseCurrency: 'NGN',
    catalogPriceKobo: 10000,
    catalogProjectionVersion: 1,
    catalogAvailability: { status: 'in-stock' },
    ...overrides,
  }
}

const mongoCatalog = {
  status: 'ready',
  message: '',
  source: 'mongo-api',
  products: [],
  categories: [{
    id: 'flowers',
    name: 'Flowers',
    slug: 'flowers',
    subcategories: [{ slug: 'bouquets', name: 'Bouquets' }],
  }],
}

function renderShop(url = '/shop') {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
        <Shop />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

async function flush() {
  await act(async () => { await Promise.resolve() })
}

describe('Shop server-side mongo catalogue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.useCatalogSnapshot.mockReturnValue(mongoCatalog)
  })

  it('requests server-side search and resets to page 1', async () => {
    const p1 = makeProduct('p1')
    mocks.searchMongoCatalog
      .mockResolvedValueOnce({
        products: [p1],
        pagination: { page: 1, limit: 8, total: 2, totalPages: 2, hasNextPage: true, hasPreviousPage: false },
      })
      .mockImplementation((params) => {
        if (params.search === 'rose') {
          return Promise.resolve({
            products: [makeProduct('rose')],
            pagination: { page: 1, limit: 8, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
          })
        }
        return Promise.resolve({
          products: [p1],
          pagination: { page: 1, limit: 8, total: 2, totalPages: 2, hasNextPage: true, hasPreviousPage: false },
        })
      })

    renderShop()

    expect(await screen.findByRole('link', { name: /Product p1/ })).toBeInTheDocument()
    expect(mocks.searchMongoCatalog).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 8, sort: 'featured' }))
    expect(screen.getByText('Showing 1 of 2 products')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /load more/i })).toBeInTheDocument()

    const searchInput = screen.getByRole('searchbox', { name: /search/i })
    fireEvent.change(searchInput, { target: { value: 'rose' } })
    expect(await screen.findByRole('link', { name: /Product rose/ })).toBeInTheDocument()
    expect(mocks.searchMongoCatalog).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, search: 'rose' }))
    expect(screen.queryByRole('link', { name: /Product p1/ })).not.toBeInTheDocument()
  })

  it('sends filter/sort changes and prevents duplicate Load More requests', async () => {
    const user = userEvent.setup()
    let resolvePage2
    mocks.searchMongoCatalog
      .mockResolvedValueOnce({
        products: [makeProduct('p1')],
        pagination: { page: 1, limit: 8, total: 2, totalPages: 2, hasNextPage: true, hasPreviousPage: false },
      })
      .mockImplementationOnce(() => new Promise((resolve) => { resolvePage2 = resolve }))

    renderShop('/shop?category=flowers&subcategory=bouquets&availability=in-stock&sort=price-asc&minPrice=10&maxPrice=50')

    expect(await screen.findByRole('link', { name: /Product p1/ })).toBeInTheDocument()
    expect(mocks.searchMongoCatalog).toHaveBeenCalledWith(expect.objectContaining({
      page: 1, categorySlug: 'flowers', subcategorySlug: 'bouquets',
      availability: 'in-stock', sort: 'price-asc', minPriceKobo: 1000, maxPriceKobo: 5000,
    }))

    await user.click(screen.getByRole('button', { name: /load more/i }))
    // The grid keeps a persistent "products shown" live region, so target
    // the Load More loading status specifically instead of any status.
    await screen.findByText(/loading products/i)
    expect(mocks.searchMongoCatalog).toHaveBeenCalledTimes(2)

    resolvePage2({
      products: [makeProduct('p1'), makeProduct('p2')],
      pagination: { page: 2, limit: 8, total: 2, totalPages: 2, hasNextPage: false, hasPreviousPage: true },
    })
    expect(await screen.findByRole('link', { name: /Product p2/ })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Product/ })).toHaveLength(2)
  })

  it('shows loading, empty, error and retry states for server results', async () => {
    const user = userEvent.setup()
    mocks.searchMongoCatalog
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({
        products: [],
        pagination: { page: 1, limit: 8, total: 0, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
      })

    renderShop()
    expect(await screen.findByRole('alert')).toHaveTextContent(/offline/i)

    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('heading', { name: 'No products found' })).toBeInTheDocument()
    expect(mocks.searchMongoCatalog).toHaveBeenCalledTimes(2)
  })

  it('does not use server search when mongo catalogue is not ready', async () => {
    mocks.useCatalogSnapshot.mockReturnValue({ ...mongoCatalog, status: 'loading', message: 'Loading catalogue…' })
    renderShop()
    expect(screen.getByRole('status')).toHaveTextContent(/loading products/i)
    await flush()
    expect(mocks.searchMongoCatalog).not.toHaveBeenCalled()
  })
})
