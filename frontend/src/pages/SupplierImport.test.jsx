import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import SupplierImport from './SupplierImport'

const {
  getAliExpressConfig,
  initiateAliExpressAuth,
  getSupplierProductDetails,
  importSupplierProduct,
  searchSupplierProducts,
} = vi.hoisted(() => ({
  getAliExpressConfig: vi.fn(),
  initiateAliExpressAuth: vi.fn(),
  getSupplierProductDetails: vi.fn(),
  importSupplierProduct: vi.fn(),
  searchSupplierProducts: vi.fn(),
}))

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    admin: { id: 'admin-1', email: 'admin@example.test' },
    adminLoading: false,
    hasAdminPermission: () => true,
  }),
}))

vi.mock('../services/adminService', () => ({
  getAliExpressConfig,
  initiateAliExpressAuth,
}))

vi.mock('../services/supplierService', () => ({
  getSupplierProductDetails,
  importSupplierProduct,
  searchSupplierProducts,
}))

function renderImporter() {
  return render(
    <MemoryRouter initialEntries={['/admin/aliexpress/import']}>
      <SupplierImport />
    </MemoryRouter>,
  )
}

describe('SupplierImport', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await i18n.changeLanguage('en')
    getAliExpressConfig.mockResolvedValue({
      data: { appConfigured: true, connected: true },
    })
  })

  it('searches and imports a product as a valid draft without a client-generated ID', async () => {
    const user = userEvent.setup()
    searchSupplierProducts.mockResolvedValue({
      products: [{ supplierProductId: 'ae-product-1', supplierName: 'Pendant' }],
    })
    getSupplierProductDetails.mockResolvedValue({
      product: {
        supplierProductId: 'ae-product-1',
        supplierName: 'Pendant',
        supplierDescription: 'Pendant description',
        supplierCategory: 'Jewelry',
        supplierImages: [],
        supplierVariants: [{
          supplierVariantId: 'variant-1',
          supplierSku: 'SKU-1',
          supplierStatus: 'active',
        }],
      },
    })
    importSupplierProduct.mockResolvedValue({
      id: '65f00a9f6b6f2f47a620abcd',
      status: 'draft',
    })

    renderImporter()
    await screen.findByText('AliExpress account connected.')
    await user.type(screen.getByRole('searchbox'), 'pendant')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await user.click(await screen.findByRole('button', { name: 'Review & Import' }))
    await user.click(await screen.findByRole('button', { name: 'Import as Draft' }))

    await waitFor(() => expect(importSupplierProduct).toHaveBeenCalledTimes(1))
    const [{ product }] = importSupplierProduct.mock.calls[0]
    expect(product).not.toHaveProperty('productId')
    expect(product.variants[0].options[0]).toMatchObject({
      sku: 'SKU-1',
      stockTrackingMode: 'untracked',
      stockQuantity: null,
    })
    expect(screen.getByText('Generated product ID: 65f00a9f6b6f2f47a620abcd')).toBeInTheDocument()
  })

  it('shows backend setup instructions instead of product search when credentials are missing', async () => {
    getAliExpressConfig.mockResolvedValue({
      data: { appConfigured: false, connected: false },
    })

    renderImporter()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'AliExpress is not configured on the backend.',
    )
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })
})
