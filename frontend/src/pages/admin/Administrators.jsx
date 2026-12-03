import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import {
  listAdmins as apiListAdmins,
  createAdmin as apiCreateAdmin,
  updateAdmin as apiUpdateAdmin,
  deleteAdmin as apiDeleteAdmin,
} from '../../services/adminService'
import { Edit, RefreshCw, Search, Plus, Trash2 } from 'lucide-react'
import { Modal } from '../../components/admin/Modal'
import { FormField } from '../../components/admin/FormField'
import SEO from '../../components/seo/SEO'

const ROLE_OPTIONS = ['SUPER_ADMIN', 'ADMIN', 'ANALYST']

export default function AdminAdministrators() {
  const { isSuperAdmin: isSuperAdminCb, hasAdminPermission } = useAuth()
  const [admins, setAdmins] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  const [openCreate, setOpenCreate] = useState(false)
  const [openEdit, setOpenEdit] = useState(false)
  const [openDelete, setOpenDelete] = useState(false)
  const [editingAdmin, setEditingAdmin] = useState(null)
  const [deletingAdmin, setDeletingAdmin] = useState(null)
  const [saveLoading, setSaveLoading] = useState(false)

  const createForm = { email: '', role: 'ADMIN', name: '' }
  const editForm = {}

  useEffect(() => {
    if (!hasAdminPermission('admins:read')) return
    loadAdmins()
  }, [hasAdminPermission])

  async function loadAdmins() {
    setLoading(true)
    setError('')
    try {
      const response = await apiListAdmins()
      setAdmins(Array.isArray(response?.data) ? response.data : [])
    } catch (cause) {
      setError(cause.message || 'Administrators could not be loaded.')
    } finally {
      setLoading(false)
    }
  }

  async function handleCreate(event) {
    event.preventDefault()
    if (!isSuperAdminCb() || !hasAdminPermission('admins:write')) return
    setSaveLoading(true)
    setError('')
    try {
      await apiCreateAdmin({ email: createForm.email, role: createForm.role, name: createForm.name })
      setOpenCreate(false)
      Object.assign(createForm, { email: '', role: 'ADMIN', name: '' })
      await loadAdmins()
    } catch (cause) {
      setError(cause.message || 'Administrator could not be created.')
    } finally {
      setSaveLoading(false)
    }
  }

  async function handleSave(event) {
    event.preventDefault()
    if (!editingAdmin || !isSuperAdminCb() || !hasAdminPermission('admins:write')) return
    setSaveLoading(true)
    setError('')
    try {
      await apiUpdateAdmin(editingAdmin.id, { email: editForm.email, role: editForm.role, name: editForm.name })
      setOpenEdit(false)
      setEditingAdmin(null)
      await loadAdmins()
    } catch (cause) {
      setError(cause.message || 'Administrator could not be updated.')
    } finally {
      setSaveLoading(false)
    }
  }

  async function handleDelete() {
    if (!deletingAdmin || !isSuperAdminCb() || !hasAdminPermission('admins:write')) return
    setSaveLoading(true)
    setError('')
    try {
      await apiDeleteAdmin(deletingAdmin.id)
      setOpenDelete(false)
      setDeletingAdmin(null)
      await loadAdmins()
    } catch (cause) {
      setError(cause.message || 'Administrator could not be deleted.')
    } finally {
      setSaveLoading(false)
    }
  }

  if (!hasAdminPermission('admins:read')) {
    return (
      <div className="admin-page">
        <SEO title="Administrators | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Administrators</h1></div>
        <p>You do not have permission to view administrators.</p>
      </div>
    )
  }

  const filtered = admins.filter((a) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    return String(a.email || '').toLowerCase().includes(term) || String(a.name || '').toLowerCase().includes(term)
  })

  return (
    <div className="admin-page">
      <SEO title="Administrators | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Administrators</h1>
          <p>Manage administrator accounts (SUPER_ADMIN only).</p>
        </div>
        <div className="admin-page-actions">
          {isSuperAdminCb() && (
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => { setOpenCreate(true); setError('') }}
              disabled={!hasAdminPermission('admins:write')}
            >
              <Plus size={16} aria-hidden="true" /> Add Administrator
            </button>
          )}
          <button className="btn btn-secondary" type="button" onClick={loadAdmins} disabled={loading || !isSuperAdminCb()}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      {!isSuperAdminCb() && (
        <div className="admin-info-card">
          <p>Only SUPER_ADMIN can view and manage administrator accounts.</p>
        </div>
      )}

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-search-bar">
        <Search size={16} aria-hidden="true" />
        <input
          className="admin-search-input"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search administrators by email or name"
        />
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Email</th>
              <th>Name</th>
              <th>Role</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="5">Loading administrators…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="5">No administrators found.</td></tr>
            ) : (
              filtered.map((admin) => (
                <tr key={admin.id}>
                  <td>{admin.id}</td>
                  <td>{admin.email}</td>
                  <td>{admin.name || '—'}</td>
                  <td>
                    <span className={`admin-badge admin-badge-role-${admin.role?.toLowerCase()}`}>
                      {admin.role || 'ADMIN'}
                    </span>
                  </td>
                  <td>
                    {isSuperAdminCb() && admin.role !== 'SUPER_ADMIN' ? (
                      <>
                        <button
                          className="btn btn-sm btn-outline"
                          type="button"
                          onClick={() => {
                            setEditingAdmin(admin)
                            Object.assign(editForm, { email: admin.email, role: admin.role, name: admin.name })
                            setOpenEdit(true)
                            setError('')
                          }}
                          disabled={!hasAdminPermission('admins:write')}
                        >
                          <Edit size={16} aria-hidden="true" /> Edit
                        </button>
                        <button
                          className="btn btn-sm btn-outline"
                          type="button"
                          onClick={() => { setDeletingAdmin(admin); setOpenDelete(true); setError('') }}
                          style={{ color: 'var(--color-error)' }}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </>
                    ) : (
                      <span className="admin-read-only">Protected</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {isSuperAdminCb() && (
        <Modal isOpen={openCreate} onClose={() => setOpenCreate(false)} title="Add Administrator">
          <form className="admin-form" onSubmit={handleCreate}>
            <FormField label="Email" id="admin-email" type="email" required value={createForm.email} onChange={(v) => { createForm.email = v }} disabled={saveLoading} />
            <FormField label="Name" id="admin-name" value={createForm.name} onChange={(v) => { createForm.name = v }} disabled={saveLoading} />
            <FormField label="Role" id="admin-role" type="select" value={createForm.role} onChange={(v) => { createForm.role = v }} selectOptions={ROLE_OPTIONS.map((r) => ({ label: r, value: r }))} disabled={saveLoading} />
            <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
              <button className="btn btn-primary" type="button" disabled={saveLoading || !isSuperAdminCb() || !hasAdminPermission('admins:write')} onClick={() => handleCreate(new Event('submit'))}>
                {saveLoading ? 'Creating…' : 'Create Administrator'}
              </button>
              <button className="btn btn-outline" type="button" onClick={() => setOpenCreate(false)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      {isSuperAdminCb() && (
        <Modal isOpen={openEdit} onClose={() => setOpenEdit(false)} title="Edit Administrator">
          <form className="admin-form" onSubmit={handleSave}>
            <FormField label="Email" id="edit-admin-email" type="email" required value={editForm.email || ''} onChange={(v) => { editForm.email = v }} disabled={saveLoading} />
            <FormField label="Name" id="edit-admin-name" value={editForm.name || ''} onChange={(v) => { editForm.name = v }} disabled={saveLoading} />
            <FormField label="Role" id="edit-admin-role" type="select" value={editForm.role || 'ADMIN'} onChange={(v) => { editForm.role = v }} selectOptions={ROLE_OPTIONS.map((r) => ({ label: r, value: r }))} disabled={saveLoading} />
            <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
              <button className="btn btn-primary" type="button" disabled={saveLoading || !isSuperAdminCb() || !hasAdminPermission('admins:write')} onClick={() => handleSave(new Event('submit'))}>
                {saveLoading ? 'Saving…' : 'Save Changes'}
              </button>
              <button className="btn btn-outline" type="button" onClick={() => setOpenEdit(false)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      {isSuperAdminCb() && (
        <Modal isOpen={openDelete} onClose={() => setOpenDelete(false)} title="Delete Administrator">
          <div className="admin-form">
            <p>Delete administrator <strong>{deletingAdmin?.email || ''}</strong>?</p>
            <p className="admin-form-hint">This action cannot be undone.</p>
            <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
              <button className="btn btn-danger" type="button" disabled={saveLoading} onClick={handleDelete}>
                {saveLoading ? 'Deleting…' : 'Delete'}
              </button>
              <button className="btn btn-outline" type="button" onClick={() => setOpenDelete(false)}>Cancel</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
