import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Search, ArrowLeft } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useAuth } from '../../hooks/useAuth'
import {
  listAdminRefunds,
  getAdminRefund,
  updateRefundStatus,
  REFUND_REASONS,
  REFUND_STATUSES,
} from '../../services/refundApi'

const REASON_LABELS = Object.fromEntries(REFUND_REASONS.map((r) => [r.value, r.label]))
const STATUS_LABELS = Object.fromEntries(REFUND_STATUSES.map((s) => [s.value, s.label]))

function statusClass(status) {
  return `admin-badge admin-badge-${status}`
}

export default function AdminRefunds() {
  const { hasAdminPermission } = useAuth()
  const canRead = hasAdminPermission('refunds:read')
  const canWrite = hasAdminPermission('refunds:write')

  const [refunds, setRefunds] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 })
  const [requestedPage, setRequestedPage] = useState(1)
  const [reloadToken, setReloadToken] = useState(0)

  const [selected, setSelected] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [decisionStatus, setDecisionStatus] = useState('')
  const [adminNotes, setAdminNotes] = useState('')
  const [decisionError, setDecisionError] = useState('')
  const [decisionSuccess, setDecisionSuccess] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!canRead) return undefined
    let active = true
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const params = { page: requestedPage, limit: pagination.limit }
        if (statusFilter !== 'all') params.status = statusFilter
        if (search) params.search = search
        const response = await listAdminRefunds(params)
        if (!active) return
        setRefunds(Array.isArray(response?.items) ? response.items : [])
        setPagination((prev) => ({
          ...prev,
          page: response?.page ?? prev.page,
          total: response?.total ?? prev.total,
          totalPages: Math.max(1, Math.ceil((response?.total ?? 0) / (response?.limit ?? prev.limit))),
        }))
      } catch (cause) {
        if (active) setError(cause.message || 'Refunds could not be loaded.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canRead, requestedPage, pagination.limit, statusFilter, search, reloadToken])

  const refresh = useCallback(() => setReloadToken((token) => token + 1), [])

  async function openDetail(id) {
    setDetailLoading(true)
    setSelected(null)
    setDecisionError('')
    setDecisionSuccess('')
    try {
      const refund = await getAdminRefund(id)
      setSelected(refund)
      setDecisionStatus(refund?.status || '')
      setAdminNotes(refund?.adminNotes || '')
    } catch (cause) {
      setError(cause.message || 'Refund could not be loaded.')
    } finally {
      setDetailLoading(false)
    }
  }

  async function handleDecision(event) {
    event.preventDefault()
    if (!selected) return
    setSaving(true)
    setDecisionError('')
    setDecisionSuccess('')
    try {
      const updated = await updateRefundStatus(selected.id, { status: decisionStatus, adminNotes })
      setSelected(updated)
      setDecisionSuccess('Decision recorded.')
      refresh()
    } catch (cause) {
      setDecisionError(cause.message || 'Decision could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  if (!canRead) {
    return (
      <div className="admin-page">
        <SEO title="Refunds | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Refunds</h1></div>
        <p>You do not have permission to view refunds.</p>
      </div>
    )
  }

  return (
    <div className="admin-page">
      <SEO title="Refunds | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Refunds</h1>
          <p>Review and decide customer refund requests. Decisions are recorded only; no money is moved.</p>
        </div>
        <div className="admin-page-actions">
          <button className="btn btn-secondary" type="button" onClick={refresh} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      {selected ? (
        <div className="admin-card">
          <div className="admin-page-header">
            <div>
              <h2>Refund #{selected.id?.slice(-8).toUpperCase()}</h2>
              <p>Order {selected.orderNumber || selected.orderId?.slice(-8).toUpperCase() || '—'}</p>
            </div>
            <div className="admin-page-actions">
              <button className="btn btn-outline btn-sm" type="button" onClick={() => setSelected(null)}>
                <ArrowLeft size={14} aria-hidden="true" /> Back
              </button>
            </div>
          </div>

          <dl className="refund-detail-grid">
            <div className="refund-detail-item">
              <dt>Status</dt>
              <dd><span className={statusClass(selected.status)}>{STATUS_LABELS[selected.status] || selected.status}</span></dd>
            </div>
            <div className="refund-detail-item">
              <dt>Customer</dt>
              <dd>{selected.customerId || '—'}</dd>
            </div>
            <div className="refund-detail-item">
              <dt>Reason</dt>
              <dd>{REASON_LABELS[selected.reason] || selected.reason || '—'}</dd>
            </div>
            <div className="refund-detail-item">
              <dt>Amount</dt>
              <dd>{selected.amountKobo != null ? `${(selected.amountKobo / 100).toFixed(2)} ${selected.currency || 'NGN'}` : '—'}</dd>
            </div>
            <div className="refund-detail-item refund-detail-item-full">
              <dt>Customer explanation</dt>
              <dd className="refund-explanation-content">{selected.explanation}</dd>
            </div>
          </dl>

          {Array.isArray(selected.history) && selected.history.length > 0 && (
            <div className="refund-detail-section">
              <h3 className="refund-section-title">Status history</h3>
              <ul className="refund-history-list" role="list">
                {selected.history.map((entry, index) => (
                  <li key={index} className="refund-history-item">
                    <div className="refund-history-status">
                      <span className={statusClass(entry.status)}>{STATUS_LABELS[entry.status] || entry.status}</span>
                    </div>
                    <div className="refund-history-meta">
                      <time dateTime={entry.at}>{entry.at ? new Date(entry.at).toLocaleString() : '—'}</time>
                      {entry.by && <span className="refund-history-by">by {entry.by}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {canWrite && (
            <form className="refund-form" onSubmit={handleDecision}>
              <div className="refund-form-grid">
                <div className="refund-form-field">
                  <label htmlFor="decision-status">Status</label>
                  <select
                    id="decision-status"
                    className="refund-form-input"
                    value={decisionStatus}
                    onChange={(e) => setDecisionStatus(e.target.value)}
                  >
                    {REFUND_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div className="refund-form-field refund-form-field-full">
                  <label htmlFor="decision-notes">Administrator notes</label>
                  <textarea
                    id="decision-notes"
                    className="refund-form-input"
                    rows="4"
                    maxLength="5000"
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    placeholder="Explain the decision or request additional information…"
                  />
                </div>
              </div>
              {decisionError && <div className="admin-error-alert" role="alert">{decisionError}</div>}
              {decisionSuccess && <p className="account-form-success" role="status">{decisionSuccess}</p>}
              <div className="refund-form-actions">
                <button type="submit" className="btn btn-primary" disabled={saving || !decisionStatus}>
                  {saving ? 'Saving…' : 'Save decision'}
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <>
          <div className="admin-search-bar">
            <Search size={16} aria-hidden="true" />
            <input
              className="admin-search-input"
              type="search"
              aria-label="Search refunds"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setRequestedPage(1); setPagination((p) => ({ ...p, page: 1 })) }}
              placeholder="Search by request or order"
            />
            <select
              className="admin-form-input"
              aria-label="Status filter"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setRequestedPage(1); setPagination((p) => ({ ...p, page: 1 })) }}
              style={{ width: '180px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
            >
              <option value="all">All statuses</option>
              {REFUND_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>

          {error && <div className="admin-error-alert" role="alert">{error}</div>}
          {detailLoading && <div className="admin-info-card">Loading refund…</div>}

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Customer</th>
                  <th>Order</th>
                  <th>Reason</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan="8">Loading refunds…</td></tr>
                ) : refunds.length === 0 ? (
                  <tr><td colSpan="8">No refunds found.</td></tr>
                ) : (
                  refunds.map((refund) => (
                    <tr key={refund.id}>
                      <td><strong>#{refund.id?.slice(-8).toUpperCase()}</strong></td>
                      <td>{refund.customerId || '—'}</td>
                      <td>{refund.orderNumber || refund.orderId?.slice(-8).toUpperCase() || '—'}</td>
                      <td>{REASON_LABELS[refund.reason] || refund.reason || '—'}</td>
                      <td>{refund.amountKobo != null ? `${(refund.amountKobo / 100).toFixed(2)} ${refund.currency || 'NGN'}` : '—'}</td>
                      <td><span className={statusClass(refund.status)}>{STATUS_LABELS[refund.status] || refund.status}</span></td>
                      <td>{refund.createdAt ? new Date(refund.createdAt).toLocaleDateString() : '—'}</td>
                      <td>
                        <button type="button" className="btn btn-sm btn-outline" onClick={() => openDetail(refund.id)}>
                          View
                        </button>
                      </td>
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
        </>
      )}
    </div>
  )
}