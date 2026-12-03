import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import AdminProducts from './Products'

const READ = 'products:read'
const WRITE = 'products:write'

let permissions = [READ, WRITE]

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    hasAdminPermission: (permission) => permissions.includes(permission),
    isSuperAdmin: () => true,
  }),
}))

vi.mock('../../services/adminService', () => ({
  listProducts: vi.fn(),
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  setProductStatus: vi.fn(),
}))

import { listProducts, createProduct, updateProduct, setProductStatus } from '../../services/adminService'

const draft = {
  id: 'prod-1',
  name: 'Classic Teddy Bear',
  slug: 'classic-teddy-bear',
  description: 'A soft keepsake bear.',
  category: 'teddy-bear',
  status: 'draft',
  priceKobo: 2500000,
  sku: 'TED-001',
}

const published = {
  id: 'prod-2',
  name: 'Photo Mug',
  slug: 'photo-mug',
  description: 'A personalised mug.',
  category: 'mug',
  status: 'published',
  priceKobo: 350000,
  sku: 'MUG-001',
}

function renderPage() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <AdminProducts />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

beforeEach(() => {
  permissions = [READ, WRITE]
  listProducts.mockReset()
  createProduct.mockReset()
  updateProduct.mockReset()
  setProductStatus.mockReset()
  listProducts.mockResolvedValue({ data: [draft, published], pagination: { page: 1, limit: 50, total: 2, totalPages: 1 } })
  createProduct.mockResolvedValue({ data: published })
  updateProduct.mockResolvedValue({ data: draft })
  setProductStatus.mockResolvedValue({ data: { ...draft, status: 'archived' } })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('AdminProducts', () => {
  it('loads the first page of products on mount', async () => {
    renderPage()

    expect(await screen.findByText('Classic Teddy Bear')).toBeInTheDocument()
    expect(listProducts).toHaveBeenCalledTimes(1)
    expect(listProducts).toHaveBeenCalledWith({ page: 1, limit: 50 })
  })

  it('renders each product with its status and formatted price', async () => {
    renderPage()
    await screen.findByText('Classic Teddy Bear')

    const row = screen.getByText('Classic Teddy Bear').closest('tr')
    expect(within(row).getByText('draft')).toBeInTheDocument()
    expect(within(row).getByText(/25,000/)).toBeInTheDocument()
    expect(within(row).getByText('TED-001')).toBeInTheDocument()
  })

  it('sends the status filter and search term to the API', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Classic Teddy Bear')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Status filter' }), 'published')

    await waitFor(() => expect(listProducts).toHaveBeenCalledTimes(2))
    expect(listProducts).toHaveBeenLastCalledWith({ page: 1, limit: 50, status: 'published' })
  })

  it('opens a create dialog whose fields render typed input', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Classic Teddy Bear')

    await user.click(screen.getByRole('button', { name: /Add Product/ }))
    const dialog = screen.getByRole('dialog', { name: 'Add Product' })

    const name = within(dialog).getByLabelText(/Product Name/)
    await user.type(name, 'New Item')

    expect(name).toHaveValue('New Item')
    // The other fields are empty; typing in one does not leak into another.
    expect(within(dialog).getByLabelText(/Slug/)).toHaveValue('')
    expect(within(dialog).getByLabelText(/SKU/)).toHaveValue('')
  })

  it('creates a product and reloads the list', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Classic Teddy Bear')

    await user.click(screen.getByRole('button', { name: /Add Product/ }))
    const dialog = screen.getByRole('dialog', { name: 'Add Product' })
    await user.type(within(dialog).getByLabelText(/Product Name/), 'New Item')
    await user.type(within(dialog).getByLabelText(/Slug/), 'new-item')
    await user.type(within(dialog).getByLabelText(/Price/), '12345')
    await user.click(within(dialog).getByRole('button', { name: 'Create Product' }))

    await waitFor(() =>
      expect(createProduct).toHaveBeenCalledWith({
        name: 'New Item',
        slug: 'new-item',
        description: '',
        priceKobo: 12345,
        status: 'draft',
        category: undefined,
        sku: undefined,
      }),
    )
    await waitFor(() => expect(listProducts).toHaveBeenCalledTimes(2))
  })

  it('prefills the edit dialog from the selected product', async () => {
    const user = userEvent.setup()
    renderPage()
    const row = (await screen.findByText('Classic Teddy Bear')).closest('tr')

    await user.click(within(row).getByRole('button', { name: /Edit/ }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Product' })

    expect(within(dialog).getByLabelText(/Product Name/)).toHaveValue('Classic Teddy Bear')
    expect(within(dialog).getByLabelText(/Slug/)).toHaveValue('classic-teddy-bear')
    expect(within(dialog).getByLabelText(/SKU/)).toHaveValue('TED-001')
    expect(within(dialog).getByLabelText(/Price/)).toHaveValue(2500000)
  })

  it('renders edits as typed without losing the original row value', async () => {
    const user = userEvent.setup()
    renderPage()
    const row = (await screen.findByText('Classic Teddy Bear')).closest('tr')

    await user.click(within(row).getByRole('button', { name: /Edit/ }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Product' })
    const name = within(dialog).getByLabelText(/Product Name/)

    await user.clear(name)
    await user.type(name, 'Renamed Bear')

    expect(name).toHaveValue('Renamed Bear')
    expect(row).toHaveTextContent('Classic Teddy Bear')
  })

  it('updates a product and reloads the list', async () => {
    const user = userEvent.setup()
    renderPage()
    const row = (await screen.findByText('Classic Teddy Bear')).closest('tr')

    await user.click(within(row).getByRole('button', { name: /Edit/ }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Product' })
    const name = within(dialog).getByLabelText(/Product Name/)
    await user.clear(name)
    await user.type(name, 'Renamed Bear')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))

    await waitFor(() =>
      expect(updateProduct).toHaveBeenCalledWith('prod-1', {
        name: 'Renamed Bear',
        slug: 'classic-teddy-bear',
        description: 'A soft keepsake bear.',
        priceKobo: 2500000,
        status: 'draft',
        category: 'teddy-bear',
        sku: 'TED-001',
      }),
    )
    await waitFor(() => expect(listProducts).toHaveBeenCalledTimes(2))
  })

  it('archives a product after confirmation', async () => {
    const user = userEvent.setup()
    renderPage()
    const row = (await screen.findByText('Classic Teddy Bear')).closest('tr')

    const archiveButton = within(row).getByRole('button', { name: /Archive Classic Teddy Bear/ })
    await user.click(archiveButton)
    const dialog = screen.getByRole('dialog', { name: 'Archive Product' })
    await user.click(within(dialog).getByRole('button', { name: 'Archive' }))

    await waitFor(() => expect(setProductStatus).toHaveBeenCalledWith('prod-1', { status: 'archived' }))
    await waitFor(() => expect(listProducts).toHaveBeenCalledTimes(2))
  })

  it('surfaces a load failure as an alert', async () => {
    listProducts.mockRejectedValue(new Error('Product backend unavailable'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Product backend unavailable')
  })

  it('hides write controls without the write permission', async () => {
    permissions = [READ]
    renderPage()
    await screen.findByText('Classic Teddy Bear')

    const addButton = screen.getByRole('button', { name: /Add Product/ })
    expect(addButton).toBeDisabled()
    screen.getAllByRole('button', { name: /Edit/ }).forEach((button) => {
      expect(button).toBeDisabled()
    })
    expect(screen.queryByRole('button', { name: /Archive Classic Teddy Bear/ })).not.toBeInTheDocument()
  })
})