import { useCallback, useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Save, Clock, Mail } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useAuth } from '../../hooks/useAuth'
import {
  getSupplier,
  updateSupplier,
  updateSupplierStatus,
  verifySupplier,
  getSupplierVerificationHistory,
} from '../../services/adminService'

const STATUS_LABELS = {
  active: 'Active',
  inactive: 'Inactive',
  suspended: 'Suspended',
}

const VERIFICATION_LABELS = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
}

function statusClass(status) {
  return `admin-badge admin-badge-${status}`
}

export default function AdminSupplierDetail() {
  const { supplierId } = useParams()
  const { hasAdminPermission } = useAuth()
  const navigate = useNavigate()
  const [supplier, setSupplier] = useState(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [reloadToken, setReloadToken] = useState(0)
  const [verificationHistory, setVerificationHistory] = useState([])

  const [newStatus, setNewStatus] = useState('')
  const [newVerification, setNewVerification] = useState('')
  const [verificationNotes, setVerificationNotes] = useState('')

  const canRead = hasAdminPermission('suppliers:read')
  const canWrite = hasAdminPermission('suppliers:write')

  useEffect(() => {
    if (!canRead) return undefined
    let active = true
    const isActive = () => active
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const response = await getSupplier(supplierId)
        if (!isActive()) return
        const data = response?.data
        setSupplier(data)
        if (data) setNewStatus(data.status || '')
      } catch (cause) {
        if (!isActive()) return
        setError(cause.message || 'Supplier could not be loaded.')
      } finally {
        if (isActive()) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canRead, supplierId, reloadToken])

  const reload = useCallback(() => setReloadToken((token) => token + 1), [])

  useEffect(() => {
    if (!canRead || !supplierId) return undefined
    let active = true
    const isActive = () => active
    ;(async () => {
      try {
        const response = await getSupplierVerificationHistory(supplierId)
        if (!isActive()) return
        setVerificationHistory(Array.isArray(response?.items) ? response.items : [])
      } catch { /* intentional noop */ }
    })()
    return () => { active = false }
  }, [canRead, supplierId, reloadToken])

  if (!canRead) {
    return (
      <div className="admin-page">
        <SEO title="Supplier | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Supplier</h1></div>
        <p>You do not have permission to view suppliers.</p>
      </div>
    )
  }

  if (loading) return (
    <div className="admin-page"><SEO title="Supplier | JOJO HUB Admin" robots="noindex,nofollow" /><p>Loading supplier…</p></div>
  )

  if (!supplier && error) {
    return (
      <div className="admin-page">
        <SEO title="Supplier | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Supplier</h1></div>
        <div className="admin-error-alert" role="alert">{error}</div>
        <button className="btn btn-secondary btn-sm" type="button" onClick={reload}>
          Try again
        </button>
      </div>
    )
  }

  if (!supplier) {
    navigate('/admin/suppliers')
    return null
  }

  async function handleSave(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await updateSupplier(supplierId, {
        businessName: event.target.elements.businessName.value,
        description: event.target.elements.description.value,
        contactName: event.target.elements.contactName.value,
        contactEmail: event.target.elements.contactEmail.value,
        contactPhone: event.target.elements.contactPhone.value,
        website: event.target.elements.website.value,
        address: event.target.elements.address.value,
        country: event.target.elements.country.value,
        city: event.target.elements.city.value,
        categories: event.target.elements.categories.value ? event.target.elements.categories.value.split(',').map((c) => c.trim()).filter(Boolean) : [],
        productTypes: event.target.elements.productTypes.value ? event.target.elements.productTypes.value.split(',').map((c) => c.trim()).filter(Boolean) : [],
        notes: event.target.elements.notes.value,
      })
      setSupplier(response?.data || supplier)
      setMessage('Supplier updated.')
      reload()
    } catch (cause) {
      setError(cause.message || 'Supplier could not be updated.')
    } finally {
      setSaving(false)
    }
  }

  async function handleStatusChange(event) {
    event?.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await updateSupplierStatus(supplierId, newStatus)
      setSupplier(response?.data || supplier)
      setMessage('Supplier status updated.')
      reload()
    } catch (cause) {
      setError(cause.message || 'Supplier status could not be updated.')
    } finally {
      setSaving(false)
    }
  }

  async function handleVerify(event) {
    event?.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await verifySupplier(supplierId, { verificationStatus: newVerification, notes: verificationNotes })
      setSupplier(response?.data || supplier)
      setNewVerification('')
      setVerificationNotes('')
      setMessage('Supplier verification updated.')
      reload()
    } catch (cause) {
      setError(cause.message || 'Supplier verification could not be completed.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="admin-page">
      <SEO title={`Supplier ${supplier.supplierId || supplier.id} | JOJO HUB Admin`} robots="noindex,nofollow" />
      <div className="admin-page-header">
        <Link to="/admin/suppliers" className="btn btn-secondary btn-sm" type="button">
          <ArrowLeft size={16} aria-hidden="true" /> Back to suppliers
        </Link>
        <h1>Supplier {supplier.supplierId || supplier.id}</h1>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}
      {message && <div className="admin-success-alert" role="status">{message}</div>}

      <div className="admin-grid admin-grid-2">
        <div className="admin-card">
          <h2>Supplier details</h2>
          <form className="admin-form" onSubmit={handleSave}>
            <div className="admin-form-field">
              <label htmlFor="supplier-business-name">Business name</label>
              <input
                id="supplier-business-name"
                className="admin-form-input"
                name="businessName"
                type="text"
                value={supplier.businessName || ''}
                disabled={!canWrite || saving}
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-description">Description</label>
              <textarea
                id="supplier-description"
                className="admin-form-input"
                name="description"
                rows="3"
                disabled={!canWrite || saving}
                placeholder="Describe what this supplier provides…"
              >{supplier.description || ''}</textarea>
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-contact-name">Contact name</label>
              <input
                id="supplier-contact-name"
                className="admin-form-input"
                name="contactName"
                type="text"
                value={supplier.contactName || ''}
                disabled={!canWrite || saving}
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-contact-email">Contact email</label>
              <input
                id="supplier-contact-email"
                className="admin-form-input"
                name="contactEmail"
                type="email"
                value={supplier.contactEmail || ''}
                disabled={!canWrite || saving}
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-contact-phone">Contact phone</label>
              <input
                id="supplier-contact-phone"
                className="admin-form-input"
                name="contactPhone"
                type="text"
                value={supplier.contactPhone || ''}
                disabled={!canWrite || saving}
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-website">Website</label>
              <input
                id="supplier-website"
                className="admin-form-input"
                name="website"
                type="text"
                value={supplier.website || ''}
                disabled={!canWrite || saving}
                placeholder="https://example.com"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-address">Address</label>
              <input
                id="supplier-address"
                className="admin-form-input"
                name="address"
                type="text"
                value={supplier.address || ''}
                disabled={!canWrite || saving}
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-country">Country</label>
              <input
                id="supplier-country"
                className="admin-form-input"
                name="country"
                type="text"
                value={supplier.country || ''}
                disabled={!canWrite || saving}
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-city">City</label>
              <input
                id="supplier-city"
                className="admin-form-input"
                name="city"
                type="text"
                value={supplier.city || ''}
                disabled={!canWrite || saving}
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-categories">Categories (comma-separated)</label>
              <input
                id="supplier-categories"
                className="admin-form-input"
                name="categories"
                type="text"
                value={Array.isArray(supplier.categories) ? supplier.categories.join(', ') : ''}
                disabled={!canWrite || saving}
                placeholder="e.g. electronics, home goods"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-product-types">Product types (comma-separated)</label>
              <input
                id="supplier-product-types"
                className="admin-form-input"
                name="productTypes"
                type="text"
                value={Array.isArray(supplier.productTypes) ? supplier.productTypes.join(', ') : ''}
                disabled={!canWrite || saving}
                placeholder="e.g. electronics, apparel"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-notes">Internal notes</label>
              <textarea
                id="supplier-notes"
                className="admin-form-input"
                name="notes"
                rows="3"
                disabled={!canWrite || saving}
                placeholder="Internal administrative notes about this supplier…"
              >{supplier.notes || ''}</textarea>
            </div>
            {canWrite ? (
              <div className="admin-form-actions">
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={saving || !canWrite}
                >
                  {saving ? (<><Save size={16} aria-hidden="true" /> Saving…</>) : (
                    <>
                      <Save size={16} aria-hidden="true" /> Save changes
                    </>
                  )}
                </button>
                <button className="btn btn-outline" type="button" onClick={reload}>
                  Refresh
                </button>
              </div>
            ) : (
              <p>You do not have permission to edit supplier information.</p>
            )}
          </form>
        </div>

        <div className="admin-card">
          <h2>Status &amp; verification</h2>
          <dl className="admin-detail-list">
            <div className="admin-detail-row">
              <dt>Supplier ID</dt><dd>{supplier.supplierId || '—'}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Status</dt>
              <dd>
                <span className={statusClass(supplier.status)}>
                  {STATUS_LABELS[supplier.status] || supplier.status}
                </span>
              </dd>
            </div>
            <div className="admin-detail-row">
              <dt>Verification</dt>
              <dd>
                <span className={statusClass(supplier.verificationStatus)}>
                  {VERIFICATION_LABELS[supplier.verificationStatus] || supplier.verificationStatus}
                </span>
              </dd>
            </div>
            <div className="admin-detail-row">
              <dt>Verified at</dt><dd>{supplier.verifiedAt ? new Date(supplier.verifiedAt).toLocaleString() : '—'}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Verified by</dt><dd>{supplier.verifiedBy || '—'}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Created</dt><dd>{supplier.createdAt ? new Date(supplier.createdAt).toLocaleString() : '—'}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Last updated</dt><dd>{supplier.updatedAt ? new Date(supplier.updatedAt).toLocaleString() : '—'}</dd>
            </div>
          </dl>

          {canWrite ? (
            <>
              <div className="admin-form-field" style={{ marginTop: 'var(--space-4)' }}>
                <label htmlFor="supplier-new-status">Change status</label>
                <select
                  id="supplier-new-status"
                  className="admin-form-input"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  disabled={saving}
                >
                  <option value="">Select a status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
              <div className="admin-form-actions" style={{ marginTop: 'var(--space-2)' }}>
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={saving || !newStatus || !canWrite}
                  onClick={handleStatusChange}
                >
                  {saving ? (<><Save size={16} aria-hidden="true" /> Updating…</>) : (
                    <>
                      <Clock size={16} aria-hidden="true" /> Update status
                    </>
                  )}
                </button>
              </div>

              <div className="admin-form-field" style={{ marginTop: 'var(--space-4)' }}>
                <label htmlFor="supplier-new-verification">Verification decision</label>
                <select
                  id="supplier-new-verification"
                  className="admin-form-input"
                  value={newVerification}
                  onChange={(e) => setNewVerification(e.target.value)}
                  disabled={saving}
                >
                  <option value="">Select a decision</option>
                  <option value="pending">Pending verification</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <div className="admin-form-field">
                <label htmlFor="supplier-verification-notes">Verification notes (optional)</label>
                <textarea
                  id="supplier-verification-notes"
                  className="admin-form-input"
                  value={verificationNotes}
                  onChange={(e) => setVerificationNotes(e.target.value)}
                  rows="2"
                  disabled={saving}
                  placeholder="Record the reason for this verification decision…"
                />
              </div>
              <div className="admin-form-actions" style={{ marginTop: 'var(--space-2)' }}>
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={saving || !newVerification || !canWrite}
                  onClick={handleVerify}
                >
                  {saving ? (<><Save size={16} aria-hidden="true" /> Recording…</>) : (
                    <>
                      <Mail size={16} aria-hidden="true" /> Record verification
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <p>You do not have permission to change supplier status or verification.</p>
          )}
        </div>
      </div>

      <div className="admin-card">
        <h2>Verification history</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Action</th>
                <th>Administrator</th>
                <th>Details</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {verificationHistory.length === 0 ? (
                <tr><td colSpan="4">No verification history.</td></tr>
              ) : (
                verificationHistory.map((entry) => (
                  <tr key={entry.id || entry._id}>
                    <td>{entry.action || '—'}</td>
                    <td>{entry.adminEmail || '—'}</td>
                    <td>
                      {entry.details
                        ? `${entry.details.from || '—'} → ${entry.details.to || '—'}${entry.details.notes ? ` · ${entry.details.notes}` : ''}`
                        : '—'}
                    </td>
                    <td>{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : '—'}</td>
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
