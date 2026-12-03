import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import {
  listCategories as apiListCategories,
  createCategory as apiCreateCategory,
  updateCategory as apiUpdateCategory,
  deleteCategory as apiDeleteCategory,
} from '../../services/adminService'
import { Edit, RefreshCw, Search, Plus, Trash2 } from 'lucide-react'
import { Modal } from '../../components/admin/Modal'
import { FormField, TextAreaField } from '../../components/admin/FormField'
import SEO from '../../components/seo/SEO'

export default function AdminCategories() {
  const { hasAdminPermission } = useAuth()
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  const [openCreate, setOpenCreate] = useState(false)
  const [openEdit, setOpenEdit] = useState(false)
  const [openDelete, setOpenDelete] = useState(false)
  const [editingCategory, setEditingCategory] = useState(null)
  const [deletingCategory, setDeletingCategory] = useState(null)
  const [saveLoading, setSaveLoading] = useState(false)

  const createForm = { name: '', slug: '', description: '' }
  const editForm = {}

  useEffect(() => {
    if (!hasAdminPermission('categories:read')) return
    loadCategories()
  }, [hasAdminPermission])

  async function loadCategories() {
    setLoading(true)
    setError('')
    try {
      const response = await apiListCategories()
      setCategories(Array.isArray(response?.data) ? response.data : [])
    } catch (cause) {
      setError(cause.message || 'Categories could not be loaded.')
    } finally {
      setLoading(false)
    }
  }

  async function handleCreate(event) {
    event.preventDefault()
    if (!hasAdminPermission('categories:write')) return
    setSaveLoading(true)
    setError('')
    try {
      await apiCreateCategory({ name: createForm.name, slug: createForm.slug, description: createForm.description })
      setOpenCreate(false)
      Object.assign(createForm, { name: '', slug: '', description: '' })
      await loadCategories()
    } catch (cause) {
      setError(cause.message || 'Category could not be created.')
    } finally {
      setSaveLoading(false)
    }
  }

  async function handleSave(event) {
    event.preventDefault()
    if (!editingCategory || !hasAdminPermission('categories:write')) return
    setSaveLoading(true)
    setError('')
    try {
      await apiUpdateCategory(editingCategory.id, { name: editForm.name, slug: editForm.slug, description: editForm.description })
      setOpenEdit(false)
      setEditingCategory(null)
      await loadCategories()
    } catch (cause) {
      setError(cause.message || 'Category could not be updated.')
    } finally {
      setSaveLoading(false)
    }
  }

  async function handleDelete() {
    if (!deletingCategory || !hasAdminPermission('categories:write')) return
    setSaveLoading(true)
    setError('')
    try {
      await apiDeleteCategory(deletingCategory.id)
      setOpenDelete(false)
      setDeletingCategory(null)
      await loadCategories()
    } catch (cause) {
      setError(cause.message || 'Category could not be deleted.')
    } finally {
      setSaveLoading(false)
    }
  }

  if (!hasAdminPermission('categories:read')) {
    return (
      <div className="admin-page">
        <SEO title="Categories | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Categories</h1></div>
        <p>You do not have permission to view categories.</p>
      </div>
    )
  }

  const filtered = categories.filter((c) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    return String(c.name || '').toLowerCase().includes(term) || String(c.slug || '').toLowerCase().includes(term)
  })

  return (
    <div className="admin-page">
      <SEO title="Categories | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Categories</h1>
          <p>Organize products into categories.</p>
        </div>
        <div className="admin-page-actions">
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => { setOpenCreate(true); setError('') }}
            disabled={!hasAdminPermission('categories:write')}
          >
            <Plus size={16} aria-hidden="true" /> Add Category
          </button>
          <button className="btn btn-secondary" type="button" onClick={loadCategories} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      <div className="admin-search-bar">
        <Search size={16} aria-hidden="true" />
        <input
          className="admin-search-input"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search categories by name or slug"
        />
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Slug</th>
              <th>Description</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="4">Loading categories…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="4">No categories found.</td></tr>
            ) : (
              filtered.map((category) => (
                <tr key={category.id}>
                  <td>{category.name}</td>
                  <td>{category.slug || '—'}</td>
                  <td>{category.description || '—'}</td>
                  <td>
                    <button
                      className="btn btn-sm btn-outline"
                      type="button"
                      onClick={() => {
                        setEditingCategory(category)
                        Object.assign(editForm, { name: category.name, slug: category.slug, description: category.description })
                        setOpenEdit(true)
                        setError('')
                      }}
                      disabled={!hasAdminPermission('categories:write')}
                    >
                      <Edit size={16} aria-hidden="true" /> Edit
                    </button>
                    {hasAdminPermission('categories:write') && (
                      <button
                        className="btn btn-sm btn-outline"
                        type="button"
                        onClick={() => { setDeletingCategory(category); setOpenDelete(true); setError('') }}
                        style={{ color: 'var(--color-error)' }}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal isOpen={openCreate} onClose={() => setOpenCreate(false)} title="Add Category">
        <form className="admin-form" onSubmit={handleCreate}>
          <FormField label="Category Name" id="cat-name" required value={createForm.name} onChange={(v) => { createForm.name = v }} disabled={saveLoading} />
          <FormField label="Slug" id="cat-slug" required value={createForm.slug} onChange={(v) => { createForm.slug = v }} disabled={saveLoading} helper="URL-friendly identifier" />
          <TextAreaField label="Description" id="cat-description" value={createForm.description} onChange={(v) => { createForm.description = v }} disabled={saveLoading} />
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
            <button className="btn btn-primary" type="button" disabled={saveLoading || !hasAdminPermission('categories:write')} onClick={() => handleCreate(new Event('submit'))}>
              {saveLoading ? 'Creating…' : 'Create Category'}
            </button>
            <button className="btn btn-outline" type="button" onClick={() => setOpenCreate(false)}>Cancel</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={openEdit} onClose={() => setOpenEdit(false)} title="Edit Category">
        <form className="admin-form" onSubmit={handleSave}>
          <FormField label="Category Name" id="edit-cat-name" required value={editForm.name || ''} onChange={(v) => { editForm.name = v }} disabled={saveLoading} />
          <FormField label="Slug" id="edit-cat-slug" required value={editForm.slug || ''} onChange={(v) => { editForm.slug = v }} disabled={saveLoading} />
          <TextAreaField label="Description" id="edit-cat-description" value={editForm.description || ''} onChange={(v) => { editForm.description = v }} disabled={saveLoading} />
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
            <button className="btn btn-primary" type="button" disabled={saveLoading || !hasAdminPermission('categories:write')} onClick={() => handleSave(new Event('submit'))}>
              {saveLoading ? 'Saving…' : 'Save Changes'}
            </button>
            <button className="btn btn-outline" type="button" onClick={() => setOpenEdit(false)}>Cancel</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={openDelete} onClose={() => setOpenDelete(false)} title="Delete Category">
        <div className="admin-form">
          <p>Delete <strong>{deletingCategory?.name || 'this category'}</strong>?</p>
          <p className="admin-form-hint">Products in this category may be affected.</p>
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
            <button className="btn btn-danger" type="button" disabled={saveLoading} onClick={handleDelete}>
              {saveLoading ? 'Deleting…' : 'Delete'}
            </button>
            <button className="btn btn-outline" type="button" onClick={() => setOpenDelete(false)}>Cancel</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
