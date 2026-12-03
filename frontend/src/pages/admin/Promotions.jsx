import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import {
  listPromotions as apiListPromotions,
  createPromotion as apiCreatePromotion,
  updatePromotion as apiUpdatePromotion,
  deletePromotion as apiDeletePromotion,
} from '../../services/adminService'
import { Edit, RefreshCw, Search, Plus, Trash2 } from 'lucide-react'
import { Modal } from '../../components/admin/Modal'
import { FormField } from '../../components/admin/FormField'
import SEO from '../../components/seo/SEO'

const DISCOUNT_TYPES = ['percentage', 'fixed_amount']

export default function AdminPromotions() {
  const { hasAdminPermission } = useAuth()
  const [promotions, setPromotions] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  const [openCreate, setOpenCreate] = useState(false)
  const [openEdit, setOpenEdit] = useState(false)
  const [openDelete, setOpenDelete] = useState(false)
  const [editingPromo, setEditingPromo] = useState(null)
  const [deletingPromo, setDeletingPromo] = useState(null)
  const [saveLoading, setSaveLoading] = useState(false)

  const createForm = { code: '', discountType: 'percentage', discountValue: '', minOrderAmount: '', startsAt: '', expiresAt: '', usageLimit: '', active: 'true' }
  const editForm = {}

  useEffect(() => {
    if (!hasAdminPermission('promotions:read')) return
    loadPromotions()
  }, [hasAdminPermission])

  async function loadPromotions() {
    setLoading(true)
    setError('')
    try {
      const response = await apiListPromotions()
      setPromotions(Array.isArray(response?.data) ? response.data : [])
    } catch (cause) {
      setError(cause.message || 'Promotions could not be loaded.')
    } finally {
      setLoading(false)
    }
  }

  async function handleCreate(event) {
    event.preventDefault()
    if (!hasAdminPermission('promotions:write')) return
    setSaveLoading(true)
    setError('')
    try {
      await apiCreatePromotion({
        code: createForm.code,
        discountType: createForm.discountType,
        discountValue: Number(createForm.discountValue) || 0,
        minOrderAmount: createForm.minOrderAmount ? Number(createForm.minOrderAmount) : undefined,
        startsAt: createForm.startsAt || undefined,
        expiresAt: createForm.expiresAt || undefined,
        usageLimit: createForm.usageLimit ? Number(createForm.usageLimit) : undefined,
        active: createForm.active === 'true',
      })
      setOpenCreate(false)
      Object.assign(createForm, { code: '', discountType: 'percentage', discountValue: '', minOrderAmount: '', startsAt: '', expiresAt: '', usageLimit: '', active: 'true' })
      await loadPromotions()
    } catch (cause) {
      setError(cause.message || 'Promotion could not be created.')
    } finally {
      setSaveLoading(false)
    }
  }

  async function handleSave(event) {
    event.preventDefault()
    if (!editingPromo || !hasAdminPermission('promotions:write')) return
    setSaveLoading(true)
    setError('')
    try {
      await apiUpdatePromotion(editingPromo.id, {
        code: editForm.code || editingPromo.code,
        discountType: editForm.discountType || editingPromo.discountType,
        discountValue: editForm.discountValue != null ? Number(editForm.discountValue) : editingPromo.discountValue,
        minOrderAmount: editForm.minOrderAmount !== '' ? Number(editForm.minOrderAmount) : editingPromo.minOrderAmount,
        startsAt: editForm.startsAt || undefined,
        expiresAt: editForm.expiresAt || undefined,
        usageLimit: editForm.usageLimit !== '' ? Number(editForm.usageLimit) : editingPromo.usageLimit,
        active: editForm.active !== undefined ? editForm.active === 'true' : editingPromo.active,
      })
      setOpenEdit(false)
      setEditingPromo(null)
      await loadPromotions()
    } catch (cause) {
      setError(cause.message || 'Promotion could not be updated.')
    } finally {
      setSaveLoading(false)
    }
  }

  async function handleDelete() {
    if (!deletingPromo || !hasAdminPermission('promotions:write')) return
    setSaveLoading(true)
    setError('')
    try {
      await apiDeletePromotion(deletingPromo.id)
      setOpenDelete(false)
      setDeletingPromo(null)
      await loadPromotions()
    } catch (cause) {
      setError(cause.message || 'Promotion could not be deleted.')
    } finally {
      setSaveLoading(false)
    }
  }

  if (!hasAdminPermission('promotions:read')) {
    return (
      <div className="admin-page">
        <SEO title="Promotions | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Promotions</h1></div>
        <p>You do not have permission to view promotions.</p>
      </div>
    )
  }

  const filtered = promotions.filter((p) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    return String(p.code || '').toLowerCase().includes(term)
  })

  return (
    <div className="admin-page">
      <SEO title="Promotions | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Promotions</h1>
          <p>Manage discount codes and promotions.</p>
        </div>
        <div className="admin-page-actions">
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => { setOpenCreate(true); setError('') }}
            disabled={!hasAdminPermission('promotions:write')}
          >
            <Plus size={16} aria-hidden="true" /> Add Promotion
          </button>
          <button className="btn btn-secondary" type="button" onClick={loadPromotions} disabled={loading}>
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
          placeholder="Search promotions by code"
        />
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Type</th>
              <th>Value</th>
              <th>Min Order</th>
              <th>Active</th>
              <th>Usage Limit</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7">Loading promotions…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="7">No promotions found.</td></tr>
            ) : (
              filtered.map((promo) => (
                <tr key={promo.id}>
                  <td>{promo.code}</td>
                  <td>{promo.discountType || '—'}</td>
                  <td>{promo.discountValue != null ? promo.discountValue : '—'}</td>
                  <td>{promo.minOrderAmount != null ? promo.minOrderAmount : '—'}</td>
                  <td>
                    <span className={`admin-badge admin-badge-${promo.active ? 'active' : 'inactive'}`}>
                      {promo.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>{promo.usageLimit != null ? promo.usageLimit : '—'}</td>
                  <td>
                    <button
                      className="btn btn-sm btn-outline"
                      type="button"
                      onClick={() => {
                        setEditingPromo(promo)
                        Object.assign(editForm, {
                          code: promo.code,
                          discountType: promo.discountType,
                          discountValue: promo.discountValue,
                          minOrderAmount: promo.minOrderAmount,
                          startsAt: promo.startsAt,
                          expiresAt: promo.expiresAt,
                          usageLimit: promo.usageLimit,
                          active: String(promo.active),
                        })
                        setOpenEdit(true)
                        setError('')
                      }}
                      disabled={!hasAdminPermission('promotions:write')}
                    >
                      <Edit size={16} aria-hidden="true" /> Edit
                    </button>
                    {hasAdminPermission('promotions:write') && (
                      <button
                        className="btn btn-sm btn-outline"
                        type="button"
                        onClick={() => { setDeletingPromo(promo); setOpenDelete(true); setError('') }}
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

      <Modal isOpen={openCreate} onClose={() => setOpenCreate(false)} title="Add Promotion">
        <form className="admin-form" onSubmit={handleCreate}>
          <FormField label="Promotion Code" id="promo-code" required value={createForm.code} onChange={(v) => { createForm.code = v }} disabled={saveLoading} />
          <FormField label="Discount Type" id="promo-type" type="select" value={createForm.discountType} onChange={(v) => { createForm.discountType = v }} selectOptions={DISCOUNT_TYPES.map((t) => ({ label: t.charAt(0).toUpperCase() + t.slice(1).replace('_', ' '), value: t }))} disabled={saveLoading} />
          <FormField label="Discount Value" id="promo-value" type="number" value={createForm.discountValue} onChange={(v) => { createForm.discountValue = v }} disabled={saveLoading} helper="Percentage (e.g. 20) or fixed amount (e.g. 500 kobo)" />
          <FormField label="Min Order Amount" id="promo-min" type="number" value={createForm.minOrderAmount} onChange={(v) => { createForm.minOrderAmount = v }} disabled={saveLoading} helper="Optional minimum order value (kobo)" />
          <FormField label="Usage Limit" id="promo-limit" type="number" value={createForm.usageLimit} onChange={(v) => { createForm.usageLimit = v }} disabled={saveLoading} helper="Optional maximum uses" />
          <FormField label="Starts At" id="promo-starts" type="datetime-local" value={createForm.startsAt} onChange={(v) => { createForm.startsAt = v }} disabled={saveLoading} />
          <FormField label="Expires At" id="promo-expires" type="datetime-local" value={createForm.expiresAt} onChange={(v) => { createForm.expiresAt = v }} disabled={saveLoading} />
          <FormField label="Active" id="promo-active" type="select" value={createForm.active} onChange={(v) => { createForm.active = v }} selectOptions={[{ label: 'Yes', value: 'true' }, { label: 'No', value: 'false' }]} disabled={saveLoading} />
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
            <button className="btn btn-primary" type="button" disabled={saveLoading || !hasAdminPermission('promotions:write')} onClick={() => handleCreate(new Event('submit'))}>
              {saveLoading ? 'Creating…' : 'Create Promotion'}
            </button>
            <button className="btn btn-outline" type="button" onClick={() => setOpenCreate(false)}>Cancel</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={openEdit} onClose={() => setOpenEdit(false)} title="Edit Promotion">
        <form className="admin-form" onSubmit={handleSave}>
          <FormField label="Promotion Code" id="edit-promo-code" required value={editForm.code || ''} onChange={(v) => { editForm.code = v }} disabled={saveLoading} />
          <FormField label="Discount Type" id="edit-promo-type" type="select" value={editForm.discountType || 'percentage'} onChange={(v) => { editForm.discountType = v }} selectOptions={DISCOUNT_TYPES.map((t) => ({ label: t.charAt(0).toUpperCase() + t.slice(1).replace('_', ' '), value: t }))} disabled={saveLoading} />
          <FormField label="Discount Value" id="edit-promo-value" type="number" value={editForm.discountValue != null ? String(editForm.discountValue) : ''} onChange={(v) => { editForm.discountValue = v }} disabled={saveLoading} />
          <FormField label="Min Order Amount" id="edit-promo-min" type="number" value={editForm.minOrderAmount != null ? String(editForm.minOrderAmount) : ''} onChange={(v) => { editForm.minOrderAmount = v }} disabled={saveLoading} />
          <FormField label="Usage Limit" id="edit-promo-limit" type="number" value={editForm.usageLimit != null ? String(editForm.usageLimit) : ''} onChange={(v) => { editForm.usageLimit = v }} disabled={saveLoading} />
          <FormField label="Starts At" id="edit-promo-starts" type="datetime-local" value={editForm.startsAt || ''} onChange={(v) => { editForm.startsAt = v }} disabled={saveLoading} />
          <FormField label="Expires At" id="edit-promo-expires" type="datetime-local" value={editForm.expiresAt || ''} onChange={(v) => { editForm.expiresAt = v }} disabled={saveLoading} />
          <FormField label="Active" id="edit-promo-active" type="select" value={String(editForm.active !== undefined ? editForm.active : true)} onChange={(v) => { editForm.active = v }} selectOptions={[{ label: 'Yes', value: 'true' }, { label: 'No', value: 'false' }]} disabled={saveLoading} />
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
            <button className="btn btn-primary" type="button" disabled={saveLoading || !hasAdminPermission('promotions:write')} onClick={() => handleSave(new Event('submit'))}>
              {saveLoading ? 'Saving…' : 'Save Changes'}
            </button>
            <button className="btn btn-outline" type="button" onClick={() => setOpenEdit(false)}>Cancel</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={openDelete} onClose={() => setOpenDelete(false)} title="Delete Promotion">
        <div className="admin-form">
          <p>Delete promotion <strong>{deletingPromo?.code || ''}</strong>?</p>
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
