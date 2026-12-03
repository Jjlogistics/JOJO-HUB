import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useAuth } from '../../hooks/useAuth'
import { listPaymentInvestigations, RECONCILIATION_DECISIONS } from '../../services/paymentReconciliationApi'

const DECISION_LABELS = Object.fromEntries(RECONCILIATION_DECISIONS.map((d) => [d.value, d.label]))

function formatAmount(amount, currency) {
  if (amount == null) return '—'
  return `${Number(amount).toFixed(2)} ${currency || 'NGN'}`
}

export default function AdminInvestigations() {
  const { hasAdminPermission } = useAuth()
  const canRead = hasAdminPermission('payments:read')

  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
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
        const response = await listPaymentInvestigations({ page: requestedPage, limit: pagination.limit })
        if (!active) return
        setRecords(Array.isArray(response?.items) ? response.items : [])
        setPagination((prev) => ({
          ...prev,
          page: response?.page ?? prev.page,
          total: response?.total ?? prev.total,
          totalPages: Math.max(1, Math.ceil((response?.total ?? 0) / (response?.limit ?? prev.limit))),
        }))
      } catch (cause) {
        if (active) setError(cause.message || 'Investigation records could not be loaded.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canRead, requestedPage, pagination.limit, reloadToken])

  const refresh = useCallback(() => setReloadToken((token) => token + 1), [])

  if (!canRead) {
    return (
      <div className="admin-page">
        <SEO title="Investigations | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Investigations</h1></div>
        <p>You do not have permission to view investigations.</p>
      </div>
    )
  }

  return (
    <div className="admin-page">
      <SEO title="Investigations | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Investigations</h1>
          <p>Transactions currently flagged as under investigation. Decisions are recorded only; no money is moved.</p>
        </div>
        <div className="admin-page-actions">
          <button className="btn btn-secondary" type="button" onClick={refresh} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Reference</th>
              <th>Order</th>
              <th>Recorded amount</th>
              <th>Expected amount</th>
              <th>Decision</th>
              <th>Reason</th>
              <th>Last updated</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7">Loading investigations…</td></tr>
            ) : records.length === 0 ? (
              <tr><td colSpan="7">No transactions are currently under investigation.</td></tr>
            ) : (
              records.map((record) => (
                <tr key={record.id}>
                  <td><strong>{record.reference || record.paymentId?.slice(-8).toUpperCase() || '—'}</strong></td>
                  <td>{record.orderId ? record.orderId.slice(-8).toUpperCase() : '—'}</td>
                  <td>{formatAmount(record.recordedAmount, record.currency)}</td>
                  <td>{formatAmount(record.expectedAmount, record.currency)}</td>
                  <td>{DECISION_LABELS[record.decision] || record.decision || '—'}</td>
                  <td>{record.reason || '—'}</td>
                  <td>{record.updatedAt ? new Date(record.updatedAt).toLocaleString() : (record.decidedAt ? new Date(record.decidedAt).toLocaleString() : '—')}</td>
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