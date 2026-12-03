import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import {
  listProducts as apiListProducts,
  createProduct as apiCreateProduct,
  updateProduct as apiUpdateProduct,
  setProductStatus as apiSetProductStatus,
} from '../../services/adminService'
import { Edit, RefreshCw, Search, Plus, Archive } from 'lucide-react'
import { Modal } from '../../components/admin/Modal'
import { FormField, TextAreaField } from '../../components/admin/FormField'
import SEO from '../../components/seo/SEO'

const STATUS_OPTIONS = ['draft', 'published', 'archived']

const EMPTY_CREATE_FORM = {
  name: '', slug: '', description: '', priceKobo: '', status: 'draft', category: '', sku: '',
}

const EMPTY_EDIT_FORM = {
  name: '', slug: '', description: '', priceKobo: '', status: 'draft', category: '', sku: '',
}

function formatPriceKobo(kobo) {
  if (kobo == null) return '—'
  return (kobo / 100).toLocaleString('en-NG', { style: 'currency', currency: 'NGN' })
}

export default function AdminProducts() {
  const { hasAdminPermission } = useAuth()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 })
  // Requested page kept separate from pagination.page (server-reported) so
  // adopting the server page does not re-trigger the loader effect.
  const [requestedPage, setRequestedPage] = useState(1)
  const [reloadToken, setReloadToken] = useState(0)

  const [openCreate, setOpenCreate] = useState(false)
  const [openEdit, setOpenEdit] = useState(false)
  const [openArchive, setOpenArchive] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [archivingProduct, setArchivingProduct] = useState(null)
  const [saveLoading, setSaveLoading] = useState(false)
  // Both dialogs edit through state so every keystroke is a render-visible
  // change rather than a mutation of a value that was already rendered.
  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM)
  const [editForm, setEditForm] = useState(EMPTY_EDIT_FORM)

  const canReadProducts = hasAdminPermission('products:read')
  const canWriteProducts = hasAdminPermission('products:write')

  // Loading runs inside the effect so the component body stays free of
  // synchronous state updates; the guard discards stale responses.
  useEffect(() => {
    if (!canReadProducts) return undefined
    let active = true
    const isActive = () => active
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const params = { page: requestedPage, limit: pagination.limit }
        if (statusFilter !== 'all') params.status = statusFilter
        if (search) params.search = search
        const response = await apiListProducts(params)
        if (!isActive()) return
        setProducts(Array.isArray(response?.data) ? response.data : [])
        if (response?.pagination) {
          setPagination((prev) => ({
            ...prev,
            page: response.pagination.page ?? prev.page,
            total: response.pagination.total ?? prev.total,
            totalPages: response.pagination.totalPages ?? prev.totalPages,
          }))
        }
      } catch (cause) {
        if (!isActive()) return
        setError(cause.message || 'Products could not be loaded.')
      } finally {
        if (isActive()) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canReadProducts, requestedPage, pagination.limit, statusFilter, search, reloadToken])

  async function handleCreate(event) {
    event.preventDefault()
    if (!canWriteProducts) return
    setSaveLoading(true)
    setError('')
    try {
      const payload = {
        name: createForm.name,
        slug: createForm.slug,
        description: createForm.description,
        priceKobo: Number(createForm.priceKobo) || 0,
        status: createForm.status,
        category: createForm.category || undefined,
        sku: createForm.sku || undefined,
      }
      await apiCreateProduct(payload)
      setOpenCreate(false)
      setCreateForm(EMPTY_CREATE_FORM)
      setReloadToken((token) => token + 1)
    } catch (cause) {
      setError(cause.message || 'Product could not be created.')
    } finally {
      setSaveLoading(false)
    }
  }

  async function handleSave(event) {
    event.preventDefault()
    if (!editingProduct || !canWriteProducts) return
    setSaveLoading(true)
    setError('')
    try {
      const payload = {
        name: editForm.name || editingProduct.name,
        slug: editForm.slug || editingProduct.slug,
        description: editForm.description,
        priceKobo: editForm.priceKobo != null && editForm.priceKobo !== '' ? Number(editForm.priceKobo) : editingProduct.priceKobo,
        status: editForm.status || editingProduct.status,
        category: editForm.category || editingProduct.category,
        sku: editForm.sku !== '' ? editForm.sku : editingProduct.sku,
      }
      await apiUpdateProduct(editingProduct.id, payload)
      setOpenEdit(false)
      setEditingProduct(null)
      setReloadToken((token) => token + 1)
    } catch (cause) {
      setError(cause.message || 'Product could not be updated.')
    } finally {
      setSaveLoading(false)
    }
  }

  async function handleStatusChange(product, status) {
    if (!canWriteProducts) return
    setSaveLoading(true)
    setError('')
    try {
      await apiSetProductStatus(product.id, { status })
      setOpenArchive(false)
      setArchivingProduct(null)
      setReloadToken((token) => token + 1)
    } catch (cause) {
      setError(cause.message || 'Product status could not be updated.')
    } finally {
      setSaveLoading(false)
    }
  }

  if (!canReadProducts) {
    return (
      <div className="admin-page">
        <SEO title="Products | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Products</h1></div>
        <p>You do not have permission to view products.</p>
      </div>
    )
  }

  const filtered = products.filter((p) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    const name = String(p.name || '').toLowerCase()
    const sku = String(p.sku || '').toLowerCase()
    return name.includes(term) || sku.includes(term)
  })

  return (
    <div className="admin-page">
      <SEO title="Products | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Products</h1>
          <p>Manage the product catalog.</p>
        </div>
        <div className="admin-page-actions">
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => { setOpenCreate(true); setError('') }}
            disabled={!canWriteProducts}
          >
            <Plus size={16} aria-hidden="true" /> Add Product
          </button>
          <button className="btn btn-secondary" type="button" onClick={() => setReloadToken((token) => token + 1)} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      <div className="admin-search-bar">
        <Search size={16} aria-hidden="true" />
        <input
          className="admin-search-input"
          type="search"
          aria-label="Search products"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          placeholder="Search products by name or SKU"
        />
        <select
          className="admin-form-input"
          aria-label="Status filter"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          style={{ width: '140px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
        >
          <option value="all">All statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
          ))}
        </select>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Slug</th>
              <th>Category</th>
              <th>Status</th>
              <th>Price</th>
              <th>SKU</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7">Loading products…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="7">No products found.</td></tr>
            ) : (
              filtered.map((product) => (
                <tr key={product.id}>
                  <td>{product.name || 'Unnamed product'}</td>
                  <td>{product.slug || '—'}</td>
                  <td>{product.category || '—'}</td>
                  <td>
                    <span className={`admin-badge admin-badge-${product.status || 'draft'}`}>
                      {product.status || 'draft'}
                    </span>
                  </td>
                  <td>{formatPriceKobo(product.priceKobo)}</td>
                  <td>{product.sku || '—'}</td>
                  <td>
                    <button
                      className="btn btn-sm btn-outline"
                      type="button"
                      onClick={() => {
                        setEditingProduct(product)
                        setEditForm({
                          name: product.name || '',
                          slug: product.slug || '',
                          description: product.description || '',
                          priceKobo: product.priceKobo != null ? String(product.priceKobo) : '',
                          status: product.status || 'draft',
                          category: product.category || '',
                          sku: product.sku != null ? String(product.sku) : '',
                        })
                        setOpenEdit(true)
                        setError('')
                      }}
                      disabled={!canWriteProducts}
                    >
                      <Edit size={16} aria-hidden="true" /> Edit
                    </button>
                    {canWriteProducts && (
                      <button
                        className="btn btn-sm btn-outline"
                        type="button"
                        aria-label={`Archive ${product.name || 'product'}`}
                        onClick={() => { setArchivingProduct(product); setOpenArchive(true); setError('') }}
                        style={{ color: 'var(--color-error)' }}
                      >
                        <Archive size={16} aria-hidden="true" />
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pagination.totalPages > 1 && (
        <div className="admin-pagination">
          <button
            className="btn btn-outline btn-sm"
            type="button"
            disabled={pagination.page <= 1 || loading}
            onClick={() => setRequestedPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span>Page {pagination.page} of {pagination.totalPages}</span>
          <button
            className="btn btn-outline btn-sm"
            type="button"
            disabled={pagination.page >= pagination.totalPages || loading}
            onClick={() => setRequestedPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}

      <Modal isOpen={openCreate} onClose={() => setOpenCreate(false)} title="Add Product">
        <form className="admin-form" onSubmit={handleCreate}>
          <FormField label="Product Name" id="create-name" required value={createForm.name} onChange={(v) => setCreateForm((current) => ({ ...current, name: v }))} disabled={saveLoading} />
          <FormField label="Slug" id="create-slug" required value={createForm.slug} onChange={(v) => setCreateForm((current) => ({ ...current, slug: v }))} disabled={saveLoading} helper="URL-friendly identifier" />
          <FormField label="SKU" id="create-sku" value={createForm.sku} onChange={(v) => setCreateForm((current) => ({ ...current, sku: v }))} disabled={saveLoading} />
          <TextAreaField label="Description" id="create-description" value={createForm.description} onChange={(v) => setCreateForm((current) => ({ ...current, description: v }))} disabled={saveLoading} />
          <FormField label="Price (NGN, kobo)" id="create-price" type="number" value={createForm.priceKobo} onChange={(v) => setCreateForm((current) => ({ ...current, priceKobo: v }))} disabled={saveLoading} helper="Amount in kobo (1/100 NGN)" />
          <FormField label="Category" id="create-category" value={createForm.category} onChange={(v) => setCreateForm((current) => ({ ...current, category: v }))} disabled={saveLoading} />
          <FormField label="Status" id="create-status" type="select" value={createForm.status} onChange={(v) => setCreateForm((current) => ({ ...current, status: v }))} selectOptions={STATUS_OPTIONS.map((s) => ({ label: s.charAt(0).toUpperCase() + s.slice(1), value: s }))} disabled={saveLoading} />
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
            <button className="btn btn-primary" type="button" disabled={saveLoading || !canWriteProducts} onClick={() => handleCreate(new Event('submit'))}>
              {saveLoading ? 'Creating…' : 'Create Product'}
            </button>
            <button className="btn btn-outline" type="button" onClick={() => setOpenCreate(false)}>Cancel</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={openEdit} onClose={() => setOpenEdit(false)} title="Edit Product">
        <form className="admin-form" onSubmit={handleSave}>
          <FormField label="Product Name" id="edit-name" required value={editForm.name} onChange={(v) => setEditForm((current) => ({ ...current, name: v }))} disabled={saveLoading} />
          <FormField label="Slug" id="edit-slug" required value={editForm.slug} onChange={(v) => setEditForm((current) => ({ ...current, slug: v }))} disabled={saveLoading} />
          <TextAreaField label="Description" id="edit-description" value={editForm.description} onChange={(v) => setEditForm((current) => ({ ...current, description: v }))} disabled={saveLoading} />
          <FormField label="Price (NGN, kobo)" id="edit-price" type="number" value={editForm.priceKobo} onChange={(v) => setEditForm((current) => ({ ...current, priceKobo: v }))} disabled={saveLoading} />
          <FormField label="Category" id="edit-category" value={editForm.category} onChange={(v) => setEditForm((current) => ({ ...current, category: v }))} disabled={saveLoading} />
          <FormField label="SKU" id="edit-sku" value={editForm.sku} onChange={(v) => setEditForm((current) => ({ ...current, sku: v }))} disabled={saveLoading} />
          <FormField label="Status" id="edit-status" type="select" value={editForm.status} onChange={(v) => setEditForm((current) => ({ ...current, status: v }))} selectOptions={STATUS_OPTIONS.map((s) => ({ label: s.charAt(0).toUpperCase() + s.slice(1), value: s }))} disabled={saveLoading} />
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
            <button className="btn btn-primary" type="button" disabled={saveLoading || !canWriteProducts} onClick={() => handleSave(new Event('submit'))}>
              {saveLoading ? 'Saving…' : 'Save Changes'}
            </button>
            <button className="btn btn-outline" type="button" onClick={() => setOpenEdit(false)}>Cancel</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={openArchive} onClose={() => setOpenArchive(false)} title="Archive Product">
        <div className="admin-form">
          <p>Archive <strong>{archivingProduct?.name || 'this product'}</strong>?</p>
          <p className="admin-form-hint">Archived products are hidden from the catalog.</p>
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
            <button
              className="btn btn-danger"
              type="button"
              disabled={saveLoading}
              onClick={() => handleStatusChange(archivingProduct, 'archived')}
            >
              {saveLoading ? 'Archiving…' : 'Archive'}
            </button>
            <button className="btn btn-outline" type="button" onClick={() => setOpenArchive(false)}>Cancel</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}