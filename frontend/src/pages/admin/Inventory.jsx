import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import {
  listInventory as apiListInventory,
  updateInventory as apiUpdateInventory,
} from '../../services/adminService'
import { Edit, RefreshCw, Search } from 'lucide-react'
import { Modal } from '../../components/admin/Modal'
import { FormField } from '../../components/admin/FormField'
import SEO from '../../components/seo/SEO'

const TRACKING_MODES = ['tracked', 'untracked']

const EMPTY_FORM = { trackingMode: 'tracked', quantity: '', lowStockThreshold: '', reason: '' }

export default function AdminInventory() {
  const { hasAdminPermission } = useAuth()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [trackingFilter, setTrackingFilter] = useState('all')
  const [reloadToken, setReloadToken] = useState(0)

  const [openEdit, setOpenEdit] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [saveLoading, setSaveLoading] = useState(false)
  // The adjustment form is state rather than a mutable object: the fields are
  // rendered from it, so an in-place edit would be invisible to React.
  const [editForm, setEditForm] = useState(EMPTY_FORM)

  const canReadInventory = hasAdminPermission('inventory:read')
  const canWriteInventory = hasAdminPermission('inventory:write')

  // Loading runs inside the effect so the component body stays free of
  // synchronous state updates; the guard discards stale responses.
  useEffect(() => {
    if (!canReadInventory) return undefined
    let active = true
    const isActive = () => active
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const params = {}
        if (trackingFilter !== 'all') params.trackingMode = trackingFilter
        const response = await apiListInventory(params)
        if (!isActive()) return
        setItems(Array.isArray(response?.data) ? response.data : [])
      } catch (cause) {
        if (!isActive()) return
        setError(cause.message || 'Inventory could not be loaded.')
      } finally {
        if (isActive()) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canReadInventory, trackingFilter, reloadToken])

  async function handleSave(event) {
    event.preventDefault()
    if (!editingItem || !canWriteInventory) return
    setSaveLoading(true)
    setError('')
    try {
      const payload = {}
      if (editForm.trackingMode) payload.trackingMode = editForm.trackingMode
      if (editForm.quantity !== '') payload.quantity = Number(editForm.quantity)
      if (editForm.lowStockThreshold !== '') payload.lowStockThreshold = Number(editForm.lowStockThreshold)
      if (editForm.reason) payload.reason = editForm.reason
      await apiUpdateInventory(editingItem.id, payload)
      setOpenEdit(false)
      setEditingItem(null)
      setReloadToken((token) => token + 1)
    } catch (cause) {
      setError(cause.message || 'Inventory could not be updated.')
    } finally {
      setSaveLoading(false)
    }
  }

  const isLowStock = (item) => {
    const inv = item.inventory
    if (!inv || inv.trackingMode !== 'tracked') return false
    const qty = inv.quantity != null ? inv.quantity : 0
    const threshold = inv.lowStockThreshold != null ? inv.lowStockThreshold : 0
    return qty <= threshold
  }

  if (!canReadInventory) {
    return (
      <div className="admin-page">
        <SEO title="Inventory | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Inventory</h1></div>
        <p>You do not have permission to view inventory.</p>
      </div>
    )
  }

  const filtered = items.filter((item) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    const name = String(item.name || '').toLowerCase()
    const id = String(item.id || '').toLowerCase()
    return name.includes(term) || id.includes(term)
  }).filter((item) => {
    if (trackingFilter === 'all') return true
    return String(item.inventory?.trackingMode) === trackingFilter
  })

  return (
    <div className="admin-page">
      <SEO title="Inventory | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Inventory</h1>
          <p>Track and adjust product stock levels.</p>
        </div>
        <div className="admin-page-actions">
          <select
            className="admin-form-input"
            aria-label="Tracking mode filter"
            value={trackingFilter}
            onChange={(e) => setTrackingFilter(e.target.value)}
            style={{ width: '150px', padding: '0.5rem 0.75rem' }}
          >
            <option value="all">All tracking modes</option>
            {TRACKING_MODES.map((m) => (
              <option key={m} value={m}>{m.charAt(0).toUpperCase() + m.slice(1)}</option>
            ))}
          </select>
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
          aria-label="Search inventory"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search products by name or ID"
        />
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Tracking</th>
              <th>Quantity</th>
              <th>Threshold</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6">Loading inventory…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="6">No inventory records found.</td></tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id} className={isLowStock(item) ? 'admin-row-low-stock' : ''}>
                  <td>{item.name || 'Unknown product'}</td>
                  <td>
                    <span className={`admin-badge admin-badge-${item.inventory?.trackingMode || 'untracked'}`}>
                      {item.inventory?.trackingMode || 'untracked'}
                    </span>
                  </td>
                  <td>{item.inventory?.quantity != null ? item.inventory.quantity : '—'}</td>
                  <td>{item.inventory?.lowStockThreshold != null ? item.inventory.lowStockThreshold : '—'}</td>
                  <td>
                    {isLowStock(item) ? (
                      <span className="admin-badge" style={{ background: 'var(--color-warning-soft)', color: 'var(--color-warning)' }}>Low</span>
                    ) : (
                      <span className="admin-badge admin-badge-active">OK</span>
                    )}
                  </td>
                  <td>
                    <button
                      className="btn btn-sm btn-outline"
                      type="button"
                      onClick={() => {
                        setEditingItem(item)
                        setEditForm({
                          trackingMode: item.inventory?.trackingMode || 'tracked',
                          quantity: item.inventory?.quantity != null ? String(item.inventory.quantity) : '',
                          lowStockThreshold: item.inventory?.lowStockThreshold != null ? String(item.inventory.lowStockThreshold) : '',
                          reason: '',
                        })
                        setOpenEdit(true)
                        setError('')
                      }}
                      disabled={!canWriteInventory}
                    >
                      <Edit size={16} aria-hidden="true" /> Edit
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal isOpen={openEdit} onClose={() => setOpenEdit(false)} title="Adjust Inventory">
        <form className="admin-form" onSubmit={handleSave}>
          <FormField label="Tracking Mode" id="inv-mode" type="select" value={editForm.trackingMode} onChange={(v) => setEditForm((current) => ({ ...current, trackingMode: v }))} selectOptions={TRACKING_MODES.map((m) => ({ label: m.charAt(0).toUpperCase() + m.slice(1), value: m }))} disabled={saveLoading} />
          <FormField label="Quantity" id="inv-qty" type="number" value={editForm.quantity} onChange={(v) => setEditForm((current) => ({ ...current, quantity: v }))} disabled={saveLoading} helper="Tracked items only. Set blank for untracked." />
          <FormField label="Low Stock Threshold" id="inv-threshold" type="number" value={editForm.lowStockThreshold} onChange={(v) => setEditForm((current) => ({ ...current, lowStockThreshold: v }))} disabled={saveLoading} helper="Alert when quantity is at or below this level." />
          <FormField label="Reason" id="inv-reason" value={editForm.reason} onChange={(v) => setEditForm((current) => ({ ...current, reason: v }))} disabled={saveLoading} helper="Reason for this adjustment (audit trail)." />
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
            <button className="btn btn-primary" type="button" disabled={saveLoading || !canWriteInventory} onClick={() => handleSave(new Event('submit'))}>
              {saveLoading ? 'Saving…' : 'Save Changes'}
            </button>
            <button className="btn btn-outline" type="button" onClick={() => setOpenEdit(false)}>Cancel</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}