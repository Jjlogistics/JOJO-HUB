import { useCallback, useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Save, RefreshCw } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useAuth } from '../../hooks/useAuth'
import {
  listSupplierProducts,
  createSupplierProduct,
  updateSupplierProduct,
  recordSupplierProductVerification,
  deleteSupplierProduct,
} from '../../services/adminService'

export default function AdminSupplierProductMapping() {
  const { supplierId } = useParams()
  const { hasAdminPermission } = useAuth()

  const [mappings, setMappings] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [reloadToken, setReloadToken] = useState(0)

  const [newProductId, setNewProductId] = useState('')
  const [newSupplierRef, setNewSupplierRef] = useState('')
  const [newPriceKobo, setNewPriceKobo] = useState('')
  const [newIsAvailable, setNewIsAvailable] = useState(true)
  const [newAvailabilityNotes, setNewAvailabilityNotes] = useState('')

  useEffect(() => {
    if (!hasAdminPermission('suppliers:read')) return undefined
    let active = true
    queueMicrotask(() => setLoading(true))
    ;(async () => {
      try {
        const response = await listSupplierProducts(supplierId)
        if (!active) return
        setMappings(Array.isArray(response?.data) ? response.data : [])
      } catch {
        if (!active) return
        setError('Supplier products could not be loaded.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [supplierId, reloadToken, hasAdminPermission])

  const reload = useCallback(() => setReloadToken((t) => t + 1), [])

  async function handleCreateMapping(event) {
    event.preventDefault()
    setSaving('create')
    setError('')
    setMessage('')
    try {
      const response = await createSupplierProduct(supplierId, {
        productId: newProductId.trim(),
        supplierReferenceId: newSupplierRef.trim() || null,
        priceKobo: newPriceKobo ? Number(newPriceKobo) : null,
        currency: 'NGN',
        isAvailable: newIsAvailable,
        availabilityNotes: newAvailabilityNotes.trim() || null,
      })
      setMappings((prev) => [...prev, response?.data])
      setNewProductId('')
      setNewSupplierRef('')
      setNewPriceKobo('')
      setNewIsAvailable(true)
      setNewAvailabilityNotes('')
      setMessage('Supplier product mapping created.')
      reload()
    } catch (cause) {
      setError(cause.message || 'Supplier product mapping could not be created.')
    } finally {
      setSaving(null)
    }
  }

  async function handleUpdateMapping(mappingId, productId, updates) {
    setSaving(mappingId)
    setError('')
    setMessage('')
    try {
      const response = await updateSupplierProduct(supplierId, productId, updates)
      setMappings((prev) => prev.map((m) => (m.id === mappingId ? { ...m, ...response?.data } : m)))
      setMessage('Supplier product mapping updated.')
      reload()
    } catch (cause) {
      setError(cause.message || 'Supplier product mapping could not be updated.')
    } finally {
      setSaving(null)
    }
  }

  async function handleVerifyMapping(mappingId, productId) {
    setSaving(mappingId)
    setError('')
    setMessage('')
    try {
      const response = await recordSupplierProductVerification(supplierId, productId, {
        notes: 'Product verification recorded via admin dashboard.',
      })
      setMappings((prev) => prev.map((m) => (m.id === mappingId ? { ...m, ...response?.data } : m)))
      setMessage('Product verification recorded.')
      reload()
    } catch (cause) {
      setError(cause.message || 'Product verification could not be recorded.')
    } finally {
      setSaving(null)
    }
  }

  async function handleDeleteMapping(mappingId, productId) {
    if (!confirm('Remove this supplier product mapping?')) return
    setSaving(mappingId)
    setError('')
    setMessage('')
    try {
      await deleteSupplierProduct(supplierId, productId)
      setMappings((prev) => prev.filter((m) => m.id !== mappingId))
      setMessage('Supplier product mapping removed.')
      reload()
    } catch (cause) {
      setError(cause.message || 'Supplier product mapping could not be removed.')
    } finally {
      setSaving(null)
    }
  }

  if (!hasAdminPermission('suppliers:read')) {
    return (
      <div className="admin-page">
        <SEO title="Supplier products | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Supplier products</h1></div>
        <p>You do not have permission to view supplier products.</p>
      </div>
    )
  }

  return (
    <div className="admin-page">
      <SEO title={`Supplier products ${supplierId} | JOJO HUB Admin`} robots="noindex,nofollow" />
      <div className="admin-page-header">
        <Link to={`/admin/suppliers/${supplierId}`} className="btn btn-secondary btn-sm" type="button">
          <ArrowLeft size={16} aria-hidden="true" /> Back to supplier
        </Link>
        <h1>Supplier products</h1>
        <p>Manage product associations for supplier <strong>{supplierId}</strong>.</p>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}
      {message && <div className="admin-success-alert" role="status">{message}</div>}

      <div className="admin-card">
        <h2>Add product mapping</h2>
        <form className="admin-form" onSubmit={handleCreateMapping}>
          <div className="admin-form-grid">
            <div className="admin-form-field">
              <label htmlFor="mapping-product-id">JOJO HUB product ID <span style={{ color: 'var(--color-error)' }}>*</span></label>
              <input
                id="mapping-product-id"
                className="admin-form-input"
                type="text"
                value={newProductId}
                onChange={(e) => setNewProductId(e.target.value)}
                required
                disabled={saving === 'create'}
                placeholder="Product ID from catalog"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="mapping-supplier-ref">Supplier reference ID</label>
              <input
                id="mapping-supplier-ref"
                className="admin-form-input"
                type="text"
                value={newSupplierRef}
                onChange={(e) => setNewSupplierRef(e.target.value)}
                disabled={saving === 'create'}
                placeholder="Supplier's own reference for this product"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="mapping-price-kobo">Supplier price (kobo)</label>
              <input
                id="mapping-price-kobo"
                className="admin-form-input"
                type="number"
                value={newPriceKobo}
                onChange={(e) => setNewPriceKobo(e.target.value)}
                disabled={saving === 'create'}
                placeholder="0"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="mapping-is-available">Available</label>
              <select
                id="mapping-is-available"
                className="admin-form-input"
                value={newIsAvailable ? 'true' : 'false'}
                onChange={(e) => setNewIsAvailable(e.target.value === 'true')}
                disabled={saving === 'create'}
              >
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </div>
            <div className="admin-form-field">
              <label htmlFor="mapping-availability-notes">Availability notes</label>
              <textarea
                id="mapping-availability-notes"
                className="admin-form-input"
                rows="2"
                value={newAvailabilityNotes}
                onChange={(e) => setNewAvailabilityNotes(e.target.value)}
                disabled={saving === 'create'}
                placeholder="Notes about product availability…"
              />
            </div>
          </div>
          <div className="admin-form-actions">
            <button
              className="btn btn-primary"
              type="submit"
              disabled={saving === 'create' || !newProductId.trim()}
            >
              {saving === 'create' ? (<><Save size={16} aria-hidden="true" /> Creating…</>) : (
                <>
                  <Save size={16} aria-hidden="true" /> Add mapping
                </>
              )}
            </button>
            <button className="btn btn-outline" type="button" onClick={reload}>
              <RefreshCw size={16} aria-hidden="true" /> Refresh
            </button>
          </div>
        </form>
      </div>

      <div className="admin-card">
        <h2>Product mappings</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Product ID</th>
                <th>Supplier ref</th>
                <th>Price</th>
                <th>Available</th>
                <th>Last verified</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6">Loading product mappings…</td></tr>
              ) : mappings.length === 0 ? (
                <tr><td colSpan="6">No product mappings found.</td></tr>
              ) : (
                mappings.map((mapping) => (
                  <tr key={mapping.id}>
                    <td>
                      <strong>{mapping.productId || '—'}</strong>
                    </td>
                    <td>{mapping.supplierReferenceId || '—'}</td>
                    <td>
                      {mapping.priceKobo !== null
                        ? `₦${(mapping.priceKobo / 100).toLocaleString()}`
                        : '—'}
                    </td>
                    <td>
                      <span className={`admin-badge ${mapping.isAvailable ? 'admin-badge-active' : 'admin-badge-inactive'}`}>
                        {mapping.isAvailable ? 'Available' : 'Unavailable'}
                      </span>
                    </td>
                    <td>
                      {mapping.lastVerificationAt ? new Date(mapping.lastVerificationAt).toLocaleString() : '—'}
                    </td>
                    <td>
                      <div className="admin-form-actions" style={{ gap: 'var(--space-1)' }}>
                        <button
                          className="btn btn-outline btn-sm"
                          type="button"
                          disabled={saving === mapping.id}
                          onClick={() => handleUpdateMapping(mapping.id, mapping.productId, {
                            supplierReferenceId: prompt('Enter supplier reference ID:', mapping.supplierReferenceId || ''),
                          })}
                        >
                          Edit ref
                        </button>
                        <button
                          className="btn btn-outline btn-sm"
                          type="button"
                          disabled={saving === mapping.id}
                          onClick={() => handleVerifyMapping(mapping.id, mapping.productId)}
                        >
                          {saving === mapping.id ? '…' : 'Verify'}
                        </button>
                        <button
                          className="btn btn-outline btn-sm"
                          type="button"
                          disabled={saving === mapping.id}
                          onClick={() => handleDeleteMapping(mapping.id, mapping.productId)}
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
