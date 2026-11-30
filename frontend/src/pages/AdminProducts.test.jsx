import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HelmetProvider } from 'react-helmet-async'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../context/authContext'
import * as catalogProductsService from '../services/catalogProductsService'
import AdminProducts from './AdminProducts'

vi.mock('../services/catalogProductsService', () => ({
  setIdTokenGetter: vi.fn(),
  listProducts: vi.fn(),
  updateProduct: vi.fn(),
  verifyProduct: vi.fn(),
  rejectProduct: vi.fn(),
  setProductStatus: vi.fn(),
}))

const DRAFT = {
  id: 'prod-1',
  name: 'Wireless Earbuds',
  slug: 'wireless-earbuds',
  status: 'draft',
  verificationStatus: 'unverified',
  category: 'Gadgets',
  priceKobo: null,
  inventory: { trackingMode: 'tracked', quantity: 0 },
  supplier: {
    supplierProductId: '1000001',
    supplierPrice: 12.5,
    supplierCurrency: 'USD',
    supplierSourceUrl: 'https://www.aliexpress.com/item/1000001.html',
    supplierImages: [{ url: 'https://img.example.com/a.jpg', altText: 'Earbuds' }],
  },
}

function renderAdmin(value) {
  return render(
    <HelmetProvider>
      <AuthContext.Provider value={value}>
        <AdminProducts />
      </AuthContext.Provider>
    </HelmetProvider>,
  )
}

const ADMIN = {
  isAuthenticated: true,
  loading: false,
  catalogAdmin: true,
  claimsLoading: false,
  user: { email: 'admin@example.com', uid: 'uid-1' },
  getFirebaseIdToken: async () => 'id-token',
}

describe('AdminProducts access', () => {
  beforeEach(() => vi.clearAllMocks())

  it('denies users without the catalog admin claim', () => {
    renderAdmin({ ...ADMIN, catalogAdmin: false })
    expect(screen.getByRole('heading', { name: /administrator access required/i })).toBeInTheDocument()
    expect(catalogProductsService.listProducts).not.toHaveBeenCalled()
  })

  it('shows an empty state when there are no drafts', async () => {
    catalogProductsService.listProducts.mockResolvedValue({ items: [], pagination: null })
    renderAdmin(ADMIN)
    expect(await screen.findByRole('heading', { name: /no draft products/i })).toBeInTheDocument()
  })
})

describe('AdminProducts publish workflow', () => {
  beforeEach(() => vi.clearAllMocks())

  it('saves a selling price and publishes a verified draft to the storefront', async () => {
    const verifiedDraft = { ...DRAFT, verificationStatus: 'verified' }
    catalogProductsService.listProducts.mockResolvedValue({ items: [verifiedDraft], pagination: null })
    catalogProductsService.updateProduct.mockResolvedValue({ ...verifiedDraft, priceKobo: 2500 })
    catalogProductsService.setProductStatus.mockResolvedValue({ ...verifiedDraft, status: 'published' })

    renderAdmin(ADMIN)
    await screen.findByRole('heading', { name: /product management/i })

    await userEvent.type(await screen.findByLabelText(/selling price/i), '25')
    await userEvent.type(screen.getByLabelText(/category id/i), 'electronics')

    await userEvent.click(screen.getByRole('button', { name: /save draft/i }))
    await waitFor(() => expect(catalogProductsService.updateProduct).toHaveBeenCalledTimes(1))
    const changes = catalogProductsService.updateProduct.mock.calls[0][1]
    expect(changes.priceKobo).toBe(2500)
    expect(changes.priceVerification.status).toBe('verified')
    expect(changes.images[0].url).toBe('https://img.example.com/a.jpg')

    const publishButton = await screen.findByRole('button', { name: /^publish$/i })
    await userEvent.click(publishButton)
    await waitFor(() => expect(catalogProductsService.setProductStatus).toHaveBeenCalledWith('prod-1', 'published'))
    expect(await screen.findByText(/published to the staging storefront/i)).toBeInTheDocument()
  })

  it('keeps publishing disabled until a price, image and category are present', async () => {
    catalogProductsService.listProducts.mockResolvedValue({ items: [{ ...DRAFT, verificationStatus: 'verified' }], pagination: null })
    renderAdmin(ADMIN)
    await screen.findByRole('heading', { name: /product management/i })
    expect(await screen.findByRole('button', { name: /^publish$/i })).toBeDisabled()
  })

  it('keeps publishing disabled for an unverified product even when priced and categorized', async () => {
    catalogProductsService.listProducts.mockResolvedValue({ items: [DRAFT], pagination: null })
    renderAdmin(ADMIN)
    await screen.findByRole('heading', { name: /product management/i })

    await userEvent.type(await screen.findByLabelText(/selling price/i), '25')
    await userEvent.type(screen.getByLabelText(/category id/i), 'electronics')

    expect(screen.getByRole('button', { name: /^publish$/i })).toBeDisabled()
    expect(screen.getByText(/publishing is disabled until/i)).toHaveTextContent(/product verification/i)
  })
})