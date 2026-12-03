import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Search, ArrowLeft } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useAuth } from '../../hooks/useAuth'
import {
  listAdminDisputes,
  getAdminDispute,
  updateDispute,
  DISPUTE_CATEGORIES,
  DISPUTE_STATUSES,
} from '../../services/disputeApi'

const CATEGORY_LABELS = Object.fromEntries(DISPUTE_CATEGORIES.map((c) => [c.value, c.label]))
const STATUS_LABELS = Object.fromEntries(DISPUTE_STATUSES.map((s) => [s.value, s.label]))

function statusClass(status) {
  return `admin-badge admin-badge-${status}`
}

export default function AdminDisputes() {
  const { hasAdminPermission } = useAuth()
  const canRead = hasAdminPermission('disputes:read')
  const canWrite = hasAdminPermission('disputes:write')

  const [disputes, setDisputes] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 })
  const [requestedPage, setRequestedPage] = useState(1)
  const [reloadToken, setReloadToken] = useState(0)

  const [selected, setSelected] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [nextStatus, setNextStatus] = useState('')
  const [resolution, setResolution] = useState('')
  const [message, setMessage] = useState('')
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
        const response = await listAdminDisputes(params)
        if (!active) return
        setDisputes(Array.isArray(response?.items) ? response.items : [])
        setPagination((prev) => ({
          ...prev,
          page: response?.page ?? prev.page,
          total: response?.total ?? prev.total,
          totalPages: Math.max(1, Math.ceil((response?.total ?? 0) / (response?.limit ?? prev.limit))),
        }))
      } catch (cause) {
        if (active) setError(cause.message || 'Disputes could not be loaded.')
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
      const dispute = await getAdminDispute(id)
      setSelected(dispute)
      setNextStatus(dispute?.status || '')
      setResolution(dispute?.resolution || '')
      setMessage('')
    } catch (cause) {
      setError(cause.message || 'Dispute could not be loaded.')
    } finally {
      setDetailLoading(false)
    }
  }

  async function handleUpdate(event) {
    event.preventDefault()
    if (!selected) return
    setSaving(true)
    setDecisionError('')
    setDecisionSuccess('')
    try {
      const updated = await updateDispute(selected.id, {
        status: nextStatus || undefined,
        resolution: resolution.trim() || undefined,
        message: message.trim() || undefined,
      })
      setSelected(updated)
      setMessage('')
      setDecisionSuccess('Dispute updated.')
      refresh()
    } catch (cause) {
      setDecisionError(cause.message || 'Dispute could not be updated.')
    } finally {
      setSaving(false)
    }
  }

  if (!canRead) {
    return (
      <div className="admin-page">
        <SEO title="Disputes | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Disputes</h1></div>
        <p>You do not have permission to view disputes.</p>
      </div>
    )
  }

  const messages = Array.isArray(selected?.messages) ? selected.messages : []

  return (
    <div className="admin-page">
      <SEO title="Disputes | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Disputes</h1>
          <p>Investigate and resolve customer disputes. Resolution records are stored only.</p>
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
              <h2>Dispute #{selected.id?.slice(-8).toUpperCase()}</h2>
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
              <dt>Category</dt>
              <dd>{CATEGORY_LABELS[selected.category] || selected.category || '—'}</dd>
            </div>
            <div className="refund-detail-item">
              <dt>Submitted</dt>
              <dd>{selected.createdAt ? new Date(selected.createdAt).toLocaleDateString() : '—'}</dd>
            </div>
            <div className="refund-detail-item refund-detail-item-full">
              <dt>Description</dt>
              <dd className="refund-explanation-content">{selected.description}</dd>
            </div>
            {selected.evidence && (
              <div className="refund-detail-item refund-detail-item-full">
                <dt>Evidence</dt>
                <dd className="refund-explanation-content">{selected.evidence}</dd>
              </div>
            )}
          </dl>

          <div className="refund-detail-section">
            <h3 className="refund-section-title">Conversation</h3>
            {messages.length === 0 ? (
              <p className="refund-pending-notice">No messages yet.</p>
            ) : (
              <ul className="dispute-message-list" role="list">
                {messages.map((entry, index) => (
                  <li key={index} className={`dispute-message${entry.from === 'customer' ? ' is-customer' : ' is-admin'}`}>
                    <div className="dispute-message-meta">
                      <span className="dispute-message-author">{entry.from === 'customer' ? 'Customer' : 'Support'}</span>
                      <time dateTime={entry.at}>{entry.at ? new Date(entry.at).toLocaleString() : '—'}</time>
                    </div>
                    <p className="dispute-message-text">{entry.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {canWrite && (
            <form className="refund-form" onSubmit={handleUpdate}>
              <div className="refund-form-grid">
                <div className="refund-form-field">
                  <label htmlFor="dispute-status">Status</label>
                  <select id="dispute-status" className="refund-form-input" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                    {DISPUTE_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div className="refund-form-field refund-form-field-full">
                  <label htmlFor="dispute-resolution">Resolution</label>
                  <textarea
                    id="dispute-resolution"
                    className="refund-form-input"
                    rows="3"
                    maxLength="5000"
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                    placeholder="Record the resolution…"
                  />
                </div>
                <div className="refund-form-field refund-form-field-full">
                  <label htmlFor="dispute-message">Message to customer</label>
                  <textarea
                    id="dispute-message"
                    className="refund-form-input"
                    rows="3"
                    maxLength="5000"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Add a message to the conversation…"
                  />
                </div>
              </div>
              {decisionError && <div className="admin-error-alert" role="alert">{decisionError}</div>}
              {decisionSuccess && <p className="account-form-success" role="status">{decisionSuccess}</p>}
              <div className="refund-form-actions">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving…' : 'Save update'}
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
              aria-label="Search disputes"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setRequestedPage(1); setPagination((p) => ({ ...p, page: 1 })) }}
              placeholder="Search by dispute or order"
            />
            <select
              className="admin-form-input"
              aria-label="Status filter"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setRequestedPage(1); setPagination((p) => ({ ...p, page: 1 })) }}
              style={{ width: '180px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
            >
              <option value="all">All statuses</option>
              {DISPUTE_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>

          {error && <div className="admin-error-alert" role="alert">{error}</div>}
          {detailLoading && <div className="admin-info-card">Loading dispute…</div>}

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Dispute</th>
                  <th>Customer</th>
                  <th>Order</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan="7">Loading disputes…</td></tr>
                ) : disputes.length === 0 ? (
                  <tr><td colSpan="7">No disputes found.</td></tr>
                ) : (
                  disputes.map((dispute) => (
                    <tr key={dispute.id}>
                      <td><strong>#{dispute.id?.slice(-8).toUpperCase()}</strong></td>
                      <td>{dispute.customerId || '—'}</td>
                      <td>{dispute.orderNumber || dispute.orderId?.slice(-8).toUpperCase() || '—'}</td>
                      <td>{CATEGORY_LABELS[dispute.category] || dispute.category || '—'}</td>
                      <td><span className={statusClass(dispute.status)}>{STATUS_LABELS[dispute.status] || dispute.status}</span></td>
                      <td>{dispute.createdAt ? new Date(dispute.createdAt).toLocaleDateString() : '—'}</td>
                      <td>
                        <button type="button" className="btn btn-sm btn-outline" onClick={() => openDetail(dispute.id)}>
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