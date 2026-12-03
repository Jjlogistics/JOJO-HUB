import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../context/authContext'
import { createCatalogDraft, listCatalogRecords, updateCatalogDraft } from '../services/catalogAdminService'
import AdminCatalog from './AdminCatalog'

const { draftWritesEnabled } = vi.hoisted(() => ({ draftWritesEnabled: { value: false } }))

vi.mock('../services/catalogAdminService', () => ({
  get catalogDraftWritesEnabled() { return draftWritesEnabled.value },
  createCatalogDraft: vi.fn(),
  listCatalogRecords: vi.fn(),
  updateCatalogDraft: vi.fn(),
  getPublicationReadiness: (record) => ({
    complete: false,
    missing: ['Product name', 'Product description', 'Product slug', 'Product category'],
    warnings: [],
    status: record?.status || 'unknown',
  }),
}))

function renderAdmin({ permissions = [], isAdminAuthenticated = true, adminLoading = false } = {}) {
  const value = {
    isAdminAuthenticated,
    adminLoading,
    hasAdminPermission: (permission) => permissions.includes(permission),
  }
  return render(<HelmetProvider><AuthContext.Provider value={value}><AdminCatalog /></AuthContext.Provider></HelmetProvider>)
}

describe('MongoDB catalog administration access', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    draftWritesEnabled.value = false
  })

  it('denies ordinary accounts without fetching product records', () => {
    renderAdmin({ isAdminAuthenticated: false })
    expect(screen.getByRole('heading', { name: /administrator access required/i })).toBeInTheDocument()
    expect(listCatalogRecords).not.toHaveBeenCalled()
  })

  it('loads records for an administrator with product-read permission', async () => {
    listCatalogRecords.mockResolvedValue([])
    renderAdmin({ permissions: ['products:read'] })
    expect(await screen.findByRole('heading', { name: /no catalog records/i })).toBeInTheDocument()
    expect(screen.getByText(/jwt authentication and role-based permissions/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /create draft/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /publish/i })).not.toBeInTheDocument()
  })

  it('shows a permission error instead of treating access failure as an empty catalog', async () => {
    listCatalogRecords.mockRejectedValue({ code: 'permission-denied' })
    renderAdmin({ permissions: ['products:read'] })
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/catalog service denied this request/i))
  })

  it('offers draft-only controls to an administrator with product-write permission in sandbox mode', async () => {
    draftWritesEnabled.value = true
    listCatalogRecords.mockResolvedValue([{
      id: 'unfinished-item', status: 'draft', name: '', slug: '', category: '', description: '',
      priceKobo: null, priceVerification: { status: 'unverified' },
      availability: { status: 'unverified' }, inventory: { trackingMode: 'untracked', quantity: null },
      variants: [], images: [],
    }])
    renderAdmin({ permissions: ['products:read', 'products:write'] })

    expect(await screen.findByRole('heading', { name: /mongodb sandbox draft tools/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /save draft/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /publication readiness checklist/i })).toBeInTheDocument()
    expect(screen.getByText(/cannot add images, evidence, stock, variants or shipping facts/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /publish/i })).not.toBeInTheDocument()
  })

  it('creates a basic draft and saves only supported text fields', async () => {
    draftWritesEnabled.value = true
    createCatalogDraft.mockResolvedValue({ id: 'new-item', status: 'draft' })
    updateCatalogDraft.mockResolvedValue({ id: 'new-item', status: 'draft' })
    listCatalogRecords.mockResolvedValue([{
      id: 'new-item', status: 'draft', name: '', slug: '', category: '', description: '',
      priceKobo: null, priceVerification: { status: 'unverified' },
      availability: { status: 'unverified' }, inventory: { trackingMode: 'untracked', quantity: null },
      variants: [], images: [],
    }])
    renderAdmin({ permissions: ['products:read', 'products:write'] })

    const createForm = screen.getByRole('button', { name: /create draft/i }).closest('form')
    fireEvent.change(within(createForm).getByLabelText(/new product id/i), { target: { value: 'new-item' } })
    fireEvent.change(within(createForm).getByLabelText(/product name/i), { target: { value: 'Staging item' } })
    fireEvent.change(within(createForm).getByLabelText(/product slug/i), { target: { value: 'staging-item' } })
    fireEvent.click(within(createForm).getByRole('button', { name: /create draft/i }))
    await waitFor(() => expect(createCatalogDraft).toHaveBeenCalledWith({
      id: 'new-item', name: 'Staging item', slug: 'staging-item',
    }))
    expect(await screen.findByText(/not published or customer-visible/i)).toBeInTheDocument()

    fireEvent.change(screen.getAllByLabelText(/product name/i).at(-1), { target: { value: 'Updated item' } })
    fireEvent.click(screen.getByRole('button', { name: /save draft/i }))
    await waitFor(() => expect(updateCatalogDraft).toHaveBeenCalledWith({
      id: 'new-item',
      product: { name: 'Updated item', slug: '', category: '', description: '' },
    }))
    expect(screen.queryByRole('button', { name: /publish/i })).not.toBeInTheDocument()
  })

  it('does not show draft controls to an account without admin permissions', () => {
    draftWritesEnabled.value = true
    renderAdmin({ permissions: ['products:read'] })
    expect(screen.queryByRole('button', { name: /create draft/i })).not.toBeInTheDocument()
  })
})
