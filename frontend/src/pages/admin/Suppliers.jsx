import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Search } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useAuth } from '../../hooks/useAuth'
import {
  listSuppliers,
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

function verificationClass(status) {
  return `admin-badge admin-badge-${status}`
}

export default function AdminSuppliers() {
  const { hasAdminPermission } = useAuth()
  const canRead = hasAdminPermission('suppliers:read')
  const canWrite = hasAdminPermission('suppliers:write')

  const [suppliers, setSuppliers] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [verificationFilter, setVerificationFilter] = useState('all')
  const [countryFilter, setCountryFilter] = useState('all')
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
        const params = { page: requestedPage, limit: pagination.limit }
        if (statusFilter !== 'all') params.status = statusFilter
        if (verificationFilter !== 'all') params.verificationStatus = verificationFilter
        if (countryFilter !== 'all') params.country = countryFilter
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
  }, [canRead, requestedPage, pagination.limit, statusFilter, verificationFilter, countryFilter, search, reloadToken])

  const refresh = useCallback(() => setReloadToken((token) => token + 1), [])

  if (!canRead) {
    return (
      <div className="admin-page">
        <SEO title="Suppliers | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Suppliers</h1></div>
        <p>You do not have permission to view suppliers.</p>
      </div>
    )
  }

  const filtered = suppliers.filter((s) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    return String(s.supplierId || s.id || '').toLowerCase().includes(term)
      || String(s.businessName || '').toLowerCase().includes(term)
      || String(s.contactEmail || '').toLowerCase().includes(term)
      || String(s.contactName || '').toLowerCase().includes(term)
  })

  return (
    <div className="admin-page">
      <SEO title="Suppliers | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Suppliers</h1>
          <p>View and manage all registered suppliers.</p>
        </div>
        <div className="admin-page-actions">
          {canWrite && (
            <a href="/admin/suppliers/new" className="btn btn-primary" type="button">
              Add Supplier
            </a>
          )}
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
          placeholder="Search by supplier ID, business name, or contact"
        />
        <select
          className="admin-form-input"
          aria-label="Status filter"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          style={{ width: '150px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="suspended">Suspended</option>
        </select>
        <select
          className="admin-form-input"
          aria-label="Verification filter"
          value={verificationFilter}
          onChange={(e) => { setVerificationFilter(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          style={{ width: '160px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
        >
          <option value="all">All verification</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
        <select
          className="admin-form-input"
          aria-label="Country filter"
          value={countryFilter}
          onChange={(e) => { setCountryFilter(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          style={{ width: '140px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
        >
          <option value="all">All countries</option>
        </select>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Supplier</th>
              <th>Business Name</th>
              <th>Contact</th>
              <th>Country</th>
              <th>Status</th>
              <th>Verification</th>
              <th>Updated</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="8">Loading suppliers…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="8">No suppliers found.</td></tr>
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
                    <span className={statusClass(supplier.status)}>
                      {STATUS_LABELS[supplier.status] || supplier.status}
                    </span>
                  </td>
                  <td>
                    <span className={verificationClass(supplier.verificationStatus)}>
                      {VERIFICATION_LABELS[supplier.verificationStatus] || supplier.verificationStatus}
                    </span>
                  </td>
                  <td>{supplier.updatedAt ? new Date(supplier.updatedAt).toLocaleDateString() : '—'}</td>
                  <td>
                    <a
                      href={`/admin/suppliers/${supplier.id}`}
                      className="btn btn-sm btn-outline"
                      type="button"
                    >
                      View
                    </a>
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
