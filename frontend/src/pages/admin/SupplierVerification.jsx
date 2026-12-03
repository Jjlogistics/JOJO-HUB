import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Search } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useAuth } from '../../hooks/useAuth'
import {
  listSuppliers,
  verifySupplier,
} from '../../services/adminService'

const VERIFICATION_LABELS = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
}

function verificationClass(status) {
  return `admin-badge admin-badge-${status}`
}

export default function AdminSupplierVerification() {
  const { hasAdminPermission } = useAuth()
  const canRead = hasAdminPermission('suppliers:read')
  const canWrite = hasAdminPermission('suppliers:write')

  const [suppliers, setSuppliers] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [search, setSearch] = useState('')
  const [verificationFilter, setVerificationFilter] = useState('pending')
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 })
  const [requestedPage, setRequestedPage] = useState(1)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    if (!canRead) return undefined
    let active = true
    const isActive = () => active
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const params = { page: requestedPage, limit: pagination.limit, verificationStatus: verificationFilter }
        if (search) params.search = search
        const response = await listSuppliers(params)
        if (!isActive()) return
        setSuppliers(Array.isArray(response?.data) ? response.data : [])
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
        setError(cause.message || 'Suppliers could not be loaded.')
      } finally {
        if (isActive()) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canRead, requestedPage, pagination.limit, verificationFilter, search, reloadToken])

  const refresh = useCallback(() => setReloadToken((token) => token + 1), [])

  if (!canRead) {
    return (
      <div className="admin-page">
        <SEO title="Supplier verification | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Supplier verification</h1></div>
        <p>You do not have permission to view supplier verification.</p>
      </div>
    )
  }

  const filtered = suppliers.filter((s) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    return String(s.supplierId || s.id || '').toLowerCase().includes(term)
      || String(s.businessName || '').toLowerCase().includes(term)
  })

  async function handleVerify(supplierId, verificationStatus, notes) {
    setSaving(supplierId)
    setError('')
    setMessage('')
    try {
      const response = await verifySupplier(supplierId, { verificationStatus, notes })
      setSuppliers((prev) => prev.map((s) => s.id === supplierId ? { ...s, ...response?.data } : s))
      setMessage(`Supplier marked as ${verificationStatus}.`)
    } catch (cause) {
      setError(cause.message || 'Verification decision could not be recorded.')
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="admin-page">
      <SEO title="Supplier verification | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Supplier verification</h1>
          <p>Review and decide on supplier verification applications.</p>
        </div>
        <div className="admin-page-actions">
          <button className="btn btn-secondary" type="button" onClick={refresh} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      <div className="admin-search-bar">
        <Search size={16} aria-hidden="true" />
        <input
          className="admin-search-input"
          type="search"
          aria-label="Search suppliers"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          placeholder="Search by supplier ID or business name"
        />
        <select
          className="admin-form-input"
          aria-label="Verification filter"
          value={verificationFilter}
          onChange={(e) => { setVerificationFilter(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          style={{ width: '160px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
        >
          <option value="pending">Pending verification</option>
          <option value="all">All</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}
      {message && <div className="admin-success-alert" role="status">{message}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Supplier</th>
              <th>Business Name</th>
              <th>Contact</th>
              <th>Country</th>
              <th>Verification</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6">Loading suppliers…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="6">No suppliers found.</td></tr>
            ) : (
              filtered.map((supplier) => (
                <tr key={supplier.id}>
                  <td>
                    <strong>{supplier.supplierId || supplier.id}</strong>
                  </td>
                  <td>{supplier.businessName || '—'}</td>
                  <td>
                    <div>{supplier.contactName || '—'}</div>
                    <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>{supplier.contactEmail || '—'}</div>
                  </td>
                  <td>
                    {supplier.country || supplier.city
                      ? `${supplier.country || ''}${supplier.country && supplier.city ? ', ' : ''}${supplier.city || ''}`
                      : '—'}
                  </td>
                  <td>
                    <span className={verificationClass(supplier.verificationStatus)}>
                      {VERIFICATION_LABELS[supplier.verificationStatus] || supplier.verificationStatus}
                    </span>
                  </td>
                  <td>
                    {canWrite && supplier.verificationStatus === 'pending' ? (
                      <div className="admin-form-actions" style={{ gap: 'var(--space-1)' }}>
                        <button
                          className="btn btn-outline btn-sm"
                          type="button"
                          disabled={saving === supplier.id}
                          onClick={() => handleVerify(supplier.id, 'approved', 'Approved via verification queue.')}
                        >
                          {saving === supplier.id ? '…' : 'Approve'}
                        </button>
                        <button
                          className="btn btn-outline btn-sm"
                          type="button"
                          disabled={saving === supplier.id}
                          onClick={() => handleVerify(supplier.id, 'rejected', 'Rejected via verification queue.')}
                        >
                          {saving === supplier.id ? '…' : 'Reject'}
                        </button>
                      </div>
                    ) : (
                      <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>{VERIFICATION_LABELS[supplier.verificationStatus] || supplier.verificationStatus}</span>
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
    </div>
  )
}
