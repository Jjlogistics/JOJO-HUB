import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../context/authContext'
import * as aliExpressService from '../services/aliExpressService'
import AdminAliExpress from './AdminAliExpress'

vi.mock('../services/aliExpressService', () => ({
  setIdTokenGetter: vi.fn(),
  getConnectionStatus: vi.fn(),
  initiateAuthorization: vi.fn(),
  handleOAuthCallback: vi.fn(),
  refreshTokens: vi.fn(),
  disconnectIntegration: vi.fn(),
  searchProducts: vi.fn(),
  getProductDetails: vi.fn(),
  queryFreight: vi.fn(),
  importProduct: vi.fn(),
  updateImportedProduct: vi.fn(),
}))

const AUTH = { isAuthenticated: true, loading: false, getFirebaseIdToken: async () => 'id-token' }

function renderAdmin() {
  return render(
    <MemoryRouter>
      <HelmetProvider>
        <AuthContext.Provider value={AUTH}>
          <AdminAliExpress />
        </AuthContext.Provider>
      </HelmetProvider>
    </MemoryRouter>,
  )
}

describe('AdminAliExpress connection screen', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows a connect action when the central account is disconnected', async () => {
    aliExpressService.getConnectionStatus.mockResolvedValue({ status: 'disconnected' })
    renderAdmin()
    expect(await screen.findByRole('button', { name: /connect to aliexpress/i })).toBeInTheDocument()
  })

  it('shows connection metadata and a disconnect action when connected', async () => {
    aliExpressService.getConnectionStatus.mockResolvedValue({
      status: 'connected',
      provider: 'aliexpress',
      aliexpressAccountId: 'acc_1',
      accessTokenExpiresAt: '2026-01-01T00:00:00.000Z',
    })
    renderAdmin()
    expect(await screen.findByRole('button', { name: /disconnect/i })).toBeInTheDocument()
    expect(screen.getByText('acc_1')).toBeInTheDocument()
  })
})

describe('AdminAliExpress product search and import', () => {
  beforeEach(() => vi.clearAllMocks())

  it('searches, opens details, and imports a draft with supplier variants', async () => {
    aliExpressService.getConnectionStatus.mockResolvedValue({ status: 'connected' })
    aliExpressService.searchProducts.mockResolvedValue([
      { itemId: '1000001', title: 'Wireless Earbuds', itemMainPic: 'https://img.example.com/a.jpg', targetSalePrice: 12.5, currency: 'USD', orders: 10 },
    ])
    aliExpressService.getProductDetails.mockResolvedValue({
      productId: '1000001',
      title: 'Wireless Earbuds',
      description: 'Great sound',
      category: 'Gadgets',
      currency: 'USD',
      stock: 50,
      images: ['https://img.example.com/a.jpg'],
      skus: [{ skuId: 'sku-1', skuName: 'Black', price: 12.5, stock: 20, currency: 'USD' }],
    })
    aliExpressService.importProduct.mockResolvedValue({ id: 'prod-1', status: 'draft', supplierProductId: '1000001' })

    renderAdmin()
    await screen.findByRole('button', { name: /disconnect/i })

    await userEvent.type(screen.getByLabelText(/search keywords/i), 'earbuds')
    await userEvent.click(screen.getByRole('button', { name: /^search$/i }))

    const result = await screen.findByRole('button', { name: /wireless earbuds/i })
    await userEvent.click(result)

    expect(await screen.findByRole('heading', { name: /product details/i })).toBeInTheDocument()
    expect(screen.getByText(/variants \(1\)/i)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /import as draft/i }))

    await waitFor(() => expect(aliExpressService.importProduct).toHaveBeenCalledTimes(1))
    const payload = aliExpressService.importProduct.mock.calls[0][0]
    expect(payload.supplierProductId).toBe('1000001')
    expect(payload.productData.supplierVariants[0].supplierVariantId).toBe('sku-1')
    expect(payload.productData.supplierPrice).toBe(12.5)
    expect(await screen.findByText(/was imported as a draft/i)).toBeInTheDocument()
  })

  it('shows an empty state when search returns no products', async () => {
    aliExpressService.getConnectionStatus.mockResolvedValue({ status: 'connected' })
    aliExpressService.searchProducts.mockResolvedValue([])
    renderAdmin()
    await screen.findByRole('button', { name: /disconnect/i })
    await userEvent.type(screen.getByLabelText(/search keywords/i), 'nothing')
    await userEvent.click(screen.getByRole('button', { name: /^search$/i }))
    expect(await screen.findByText(/no products matched/i)).toBeInTheDocument()
  })
})