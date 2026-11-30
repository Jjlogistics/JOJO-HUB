import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Shop from './Shop'
import ProductDetails from './ProductDetails'
import { AppProvider } from '../context/AppProvider'
import { AuthProvider } from '../context/AuthProvider'
import { CurrencyProvider } from '../context/CurrencyProvider'
import { fetchCatalogProducts } from '../services/catalogService'

vi.mock('../services/catalogService', () => ({
  fetchCatalogProducts: vi.fn(),
  fetchCatalogCategories: vi.fn().mockResolvedValue([]),
}))

const BACKEND_PRODUCT = {
  id: 'backend-1',
  slug: 'backend-wireless-earbuds',
  name: 'Backend Wireless Earbuds',
  description: 'Live supplier product',
  category: 'Gadgets',
  categorySlug: 'gadgets',
  subcategory: '',
  image: 'https://img.example.com/earbuds.jpg',
  images: [{ url: 'https://img.example.com/earbuds.jpg', altText: 'Earbuds' }],
  variants: [],
  isFeatured: false,
  source: 'backend',
  catalogPriceKobo: 2500,
  catalogAvailability: { status: 'in-stock', lastCheckedAt: new Date().toISOString() },
  samplePrice: { amount: 25, currency: 'NGN' },
  pricing: { baseCurrency: 'NGN', basePriceNgn: 25, variantPricesNgn: {}, status: 'verified', lastConfirmedAt: new Date().toISOString() },
  inventory: { status: 'in-stock', quantity: 1, source: 'jojo-hub-backend', lastCheckedAt: new Date().toISOString() },
}

function withProviders(node, url = '/shop') {
  return (
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
        <AppProvider>
          <AuthProvider>
            <CurrencyProvider>{node}</CurrencyProvider>
          </AuthProvider>
        </AppProvider>
      </MemoryRouter>
    </HelmetProvider>
  )
}

describe('MongoDB catalogue products in the storefront', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchCatalogProducts.mockResolvedValue([BACKEND_PRODUCT])
  })

  it('shows a backend product on the Shop page alongside static products', async () => {
    render(withProviders(<Shop />, '/shop?search=backend'))
    expect(await screen.findByRole('link', { name: /view backend wireless earbuds/i })).toBeInTheDocument()
  })

  it('loads a backend product on the Product Details page by slug', async () => {
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/product/backend-wireless-earbuds']}>
          <AppProvider>
            <AuthProvider>
              <CurrencyProvider>
                <Routes>
                  <Route path="/product/:slug" element={<ProductDetails />} />
                </Routes>
              </CurrencyProvider>
            </AuthProvider>
          </AppProvider>
        </MemoryRouter>
      </HelmetProvider>,
    )
    expect(await screen.findByRole('heading', { name: /backend wireless earbuds/i })).toBeInTheDocument()
  })

  it('keeps the storefront working when the backend catalogue fails', async () => {
    fetchCatalogProducts.mockRejectedValue(new Error('offline'))
    render(withProviders(<Shop />))
    expect(await screen.findByRole('link', { name: /view classic rose bouquet/i })).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent(/live catalogue updates are temporarily unavailable/i)
  })
})