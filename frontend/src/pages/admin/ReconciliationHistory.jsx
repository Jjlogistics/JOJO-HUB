import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useAuth } from '../../hooks/useAuth'
import {
  listReconciliationHistory,
  RECONCILIATION_STATUSES,
  RECONCILIATION_DECISIONS,
} from '../../services/paymentReconciliationApi'

const STATUS_LABELS = Object.fromEntries(RECONCILIATION_STATUSES.map((s) => [s.value, s.label]))
const DECISION_LABELS = Object.fromEntries(RECONCILIATION_DECISIONS.map((d) => [d.value, d.label]))

function statusClass(status) {
  return `admin-badge admin-badge-${status}`
}

export default function AdminReconciliationHistory() {
  const { hasAdminPermission } = useAuth()
  const canRead = hasAdminPermission('payments:read')

  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [decisionFilter, setDecisionFilter] = useState('all')
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 })
  const [requestedPage, setRequestedPage] = useState(1)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    if (!canRead) return undefined
    let active = true
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const params = { page: requestedPage, limit: pagination.limit }
        if (statusFilter !== 'all') params.status = statusFilter
        if (decisionFilter !== 'all') params.decision = decisionFilter
        const response = await listReconciliationHistory(params)
        if (!active) return
        setEntries(Array.isArray(response?.items) ? response.items : [])
        setPagination((prev) => ({
          ...prev,
          page: response?.page ?? prev.page,
          total: response?.total ?? prev.total,
          totalPages: Math.max(1, Math.ceil((response?.total ?? 0) / (response?.limit ?? prev.limit))),
        }))
      } catch (cause) {
        if (active) setError(cause.message || 'Reconciliation history could not be loaded.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canRead, requestedPage, pagination.limit, statusFilter, decisionFilter, reloadToken])

  const refresh = useCallback(() => setReloadToken((token) => token + 1), [])

  function resetPage() {
    setRequestedPage(1)
    setPagination((p) => ({ ...p, page: 1 }))
  }

  if (!canRead) {
    return (
      <div className="admin-page">
        <SEO title="Reconciliation History | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Reconciliation History</h1></div>
        <p>You do not have permission to view reconciliation history.</p>
      </div>
    )
  }

  return (
    <div className="admin-page">
      <SEO title="Reconciliation History | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Reconciliation History</h1>
          <p>Append-only audit trail of every reconciliation decision. Historical records are never overwritten.</p>
        </div>
        <div className="admin-page-actions">
          <button className="btn btn-secondary" type="button" onClick={refresh} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      <div className="admin-search-bar" style={{ flexWrap: 'wrap' }}>
        <select
          className="admin-form-input"
          aria-label="New status filter"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); resetPage() }}
          style={{ width: '200px', padding: '0.5rem 0.75rem' }}
        >
          <option value="all">All new statuses</option>
          {RECONCILIATION_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <select
          className="admin-form-input"
          aria-label="Decision filter"
          value={decisionFilter}
          onChange={(e) => { setDecisionFilter(e.target.value); resetPage() }}
          style={{ width: '200px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
        >
          <option value="all">All decisions</option>
          {RECONCILIATION_DECISIONS.map((d) => (
            <option key={d.value} value={d.value}>{d.label}</option>
          ))}
        </select>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Reference</th>
              <th>Previous</th>
              <th>New status</th>
              <th>Decision</th>
              <th>Reason</th>
              <th>Administrator</th>
              <th>When</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7">Loading history…</td></tr>
            ) : entries.length === 0 ? (
              <tr><td colSpan="7">No reconciliation history found.</td></tr>
            ) : (
              entries.map((entry) => (
                <tr key={entry.id}>
                  <td><strong>{entry.reference || entry.paymentId?.slice(-8).toUpperCase() || '—'}</strong></td>
                  <td>{STATUS_LABELS[entry.previousStatus] || entry.previousStatus || '—'}</td>
                  <td><span className={statusClass(entry.newStatus)}>{STATUS_LABELS[entry.newStatus] || entry.newStatus}</span></td>
                  <td>{DECISION_LABELS[entry.decision] || entry.decision || '—'}</td>
                  <td>{entry.reason || '—'}</td>
                  <td>{entry.adminId || '—'}</td>
                  <td>{entry.at ? new Date(entry.at).toLocaleString() : '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pagination.totalPages > 1 && (
        <div className="admin-pagination">
          <button className="btn btn-outline btn-sm" type="button" disabled={pagination.page <= 1 || loading} onClick={() => setRequestedPage((p) => Math.max(1, p - 1))}>
            Previous
          </button>
          <span>Page {pagination.page} of {pagination.totalPages}</span>
          <button className="btn btn-outline btn-sm" type="button" disabled={pagination.page >= pagination.totalPages || loading} onClick={() => setRequestedPage((p) => p + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  )
}