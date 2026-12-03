import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Search, ArrowLeft } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useAuth } from '../../hooks/useAuth'
import {
  listPaymentTransactions,
  getPaymentTransaction,
  recordReconciliationDecision,
  RECONCILIATION_STATUSES,
  RECONCILIATION_DECISIONS,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PAYMENT_FLAGS,
} from '../../services/paymentReconciliationApi'

const STATUS_LABELS = Object.fromEntries(RECONCILIATION_STATUSES.map((s) => [s.value, s.label]))
const DECISION_LABELS = Object.fromEntries(RECONCILIATION_DECISIONS.map((d) => [d.value, d.label]))
const METHOD_LABELS = Object.fromEntries(PAYMENT_METHODS.map((m) => [m.value, m.label]))
const PAYMENT_STATUS_LABELS = Object.fromEntries(PAYMENT_STATUSES.map((s) => [s.value, s.label]))
const FLAG_LABELS = Object.fromEntries(PAYMENT_FLAGS.map((f) => [f.value, f.label]))

function statusClass(status) {
  return `admin-badge admin-badge-${status}`
}

function formatAmount(amount, currency) {
  if (amount == null) return '—'
  return `${Number(amount).toFixed(2)} ${currency || 'NGN'}`
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : '—'
}

export default function AdminPaymentTransactions() {
  const { hasAdminPermission } = useAuth()
  const canRead = hasAdminPermission('payments:read')
  const canWrite = hasAdminPermission('payments:write')

  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [reference, setReference] = useState('')
  const [orderNumber, setOrderNumber] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [methodFilter, setMethodFilter] = useState('all')
  const [reconFilter, setReconFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 })
  const [requestedPage, setRequestedPage] = useState(1)
  const [reloadToken, setReloadToken] = useState(0)

  const [selected, setSelected] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [decisionStatus, setDecisionStatus] = useState('')
  const [decision, setDecision] = useState('')
  const [reason, setReason] = useState('')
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
        if (reference) params.reference = reference
        if (orderNumber) params.orderNumber = orderNumber
        if (statusFilter !== 'all') params.status = statusFilter
        if (methodFilter !== 'all') params.method = methodFilter
        if (reconFilter !== 'all') params.reconciliationStatus = reconFilter
        if (fromDate) params.from = fromDate
        if (toDate) params.to = toDate
        const response = await listPaymentTransactions(params)
        if (!active) return
        setTransactions(Array.isArray(response?.items) ? response.items : [])
        setPagination((prev) => ({
          ...prev,
          page: response?.page ?? prev.page,
          total: response?.total ?? prev.total,
          totalPages: Math.max(1, Math.ceil((response?.total ?? 0) / (response?.limit ?? prev.limit))),
        }))
      } catch (cause) {
        if (active) setError(cause.message || 'Payment transactions could not be loaded.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canRead, requestedPage, pagination.limit, reference, orderNumber, statusFilter, methodFilter, reconFilter, fromDate, toDate, reloadToken])

  const refresh = useCallback(() => setReloadToken((token) => token + 1), [])

  function resetPage() {
    setRequestedPage(1)
    setPagination((p) => ({ ...p, page: 1 }))
  }

  async function openDetail(id) {
    setDetailLoading(true)
    setSelected(null)
    setDecisionError('')
    setDecisionSuccess('')
    try {
      const transaction = await getPaymentTransaction(id)
      setSelected(transaction)
      setDecisionStatus(transaction?.reconciliationStatus || 'pending')
      setDecision(transaction?.decision || 'reconciled')
      setReason(transaction?.reconciliationReason || '')
    } catch (cause) {
      setError(cause.message || 'Transaction could not be loaded.')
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
      await recordReconciliationDecision(selected.id, {
        status: decisionStatus,
        decision,
        reason,
      })
      // Re-fetch the enriched transaction view so the detail panel reflects the
      // new reconciliation status and history alongside the payment/order data.
      const refreshed = await getPaymentTransaction(selected.id)
      setSelected(refreshed)
      setDecisionSuccess('Reconciliation decision recorded.')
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
        <SEO title="Payment Transactions | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Payment Transactions</h1></div>
        <p>You do not have permission to view payment transactions.</p>
      </div>
    )
  }

  return (
    <div className="admin-page">
      <SEO title="Payment Transactions | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Payment Transactions</h1>
          <p>Monitor payment records and record reconciliation decisions. No money is moved and no orders are fulfilled.</p>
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
              <h2>Transaction #{selected.id?.slice(-8).toUpperCase()}</h2>
              <p>Reference {selected.reference || '—'} · Order {selected.orderNumber || (selected.orderId ? selected.orderId.slice(-8).toUpperCase() : '—')}</p>
            </div>
            <div className="admin-page-actions">
              <button className="btn btn-outline btn-sm" type="button" onClick={() => setSelected(null)}>
                <ArrowLeft size={14} aria-hidden="true" /> Back
              </button>
            </div>
          </div>

          <dl className="refund-detail-grid">
            <div className="refund-detail-item">
              <dt>Payment status</dt>
              <dd><span className={statusClass(selected.status)}>{PAYMENT_STATUS_LABELS[selected.status] || selected.status}</span></dd>
            </div>
            <div className="refund-detail-item">
              <dt>Reconciliation</dt>
              <dd><span className={statusClass(selected.reconciliationStatus)}>{STATUS_LABELS[selected.reconciliationStatus] || selected.reconciliationStatus}</span></dd>
            </div>
            <div className="refund-detail-item">
              <dt>Method</dt>
              <dd>{METHOD_LABELS[selected.method] || selected.method || '—'}</dd>
            </div>
            <div className="refund-detail-item">
              <dt>Customer</dt>
              <dd>{selected.customerEmail || selected.customerId || '—'}</dd>
            </div>
            <div className="refund-detail-item">
              <dt>Recorded amount</dt>
              <dd>{formatAmount(selected.amount, selected.currency)}</dd>
            </div>
            <div className="refund-detail-item">
              <dt>Expected amount</dt>
              <dd>{formatAmount(selected.expectedAmount, selected.currency)}</dd>
            </div>
            <div className="refund-detail-item">
              <dt>Amount delta</dt>
              <dd>{selected.amountDelta == null ? '—' : formatAmount(selected.amountDelta, selected.currency)}</dd>
            </div>
            <div className="refund-detail-item">
              <dt>Created</dt>
              <dd>{formatDate(selected.createdAt)}</dd>
            </div>
          </dl>

          {Array.isArray(selected.flags) && selected.flags.length > 0 && (
            <div className="refund-detail-section">
              <h3 className="refund-section-title">Integrity flags</h3>
              <div className="admin-badge-row">
                {selected.flags.map((flag) => (
                  <span key={flag} className="admin-badge admin-badge-mismatched">{FLAG_LABELS[flag] || flag}</span>
                ))}
              </div>
            </div>
          )}

          {Array.isArray(selected.history) && selected.history.length > 0 && (
            <div className="refund-detail-section">
              <h3 className="refund-section-title">Reconciliation history</h3>
              <ul className="refund-history-list" role="list">
                {selected.history.map((entry, index) => (
                  <li key={index} className="refund-history-item">
                    <div className="refund-history-status">
                      <span className={statusClass(entry.newStatus)}>{STATUS_LABELS[entry.newStatus] || entry.newStatus}</span>
                    </div>
                    <div className="refund-history-meta">
                      <span>{DECISION_LABELS[entry.decision] || entry.decision}</span>
                      <span>· {entry.reason}</span>
                      <time dateTime={entry.at}>{entry.at ? new Date(entry.at).toLocaleString() : '—'}</time>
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
                  <label htmlFor="decision-status">Reconciliation status</label>
                  <select
                    id="decision-status"
                    className="refund-form-input"
                    value={decisionStatus}
                    onChange={(e) => setDecisionStatus(e.target.value)}
                  >
                    {RECONCILIATION_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div className="refund-form-field">
                  <label htmlFor="decision-type">Decision</label>
                  <select
                    id="decision-type"
                    className="refund-form-input"
                    value={decision}
                    onChange={(e) => setDecision(e.target.value)}
                  >
                    {RECONCILIATION_DECISIONS.map((d) => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div className="refund-form-field refund-form-field-full">
                  <label htmlFor="decision-reason">Reason for decision</label>
                  <textarea
                    id="decision-reason"
                    className="refund-form-input"
                    rows="4"
                    maxLength="5000"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Explain the reconciliation decision. This is recorded in the audit history…"
                  />
                </div>
              </div>
              {decisionError && <div className="admin-error-alert" role="alert">{decisionError}</div>}
              {decisionSuccess && <p className="account-form-success" role="status">{decisionSuccess}</p>}
              <div className="refund-form-actions">
                <button type="submit" className="btn btn-primary" disabled={saving || !decisionStatus || !decision || !reason.trim()}>
                  {saving ? 'Saving…' : 'Record decision'}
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
              aria-label="Search by transaction reference"
              value={reference}
              onChange={(e) => { setReference(e.target.value); resetPage() }}
              placeholder="Search by transaction reference"
            />
            <input
              className="admin-search-input"
              type="search"
              aria-label="Search by order number"
              value={orderNumber}
              onChange={(e) => { setOrderNumber(e.target.value); resetPage() }}
              placeholder="Order number"
              style={{ marginLeft: 'var(--space-2)' }}
            />
          </div>

          <div className="admin-search-bar" style={{ flexWrap: 'wrap' }}>
            <select
              className="admin-form-input"
              aria-label="Payment status filter"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); resetPage() }}
              style={{ width: '170px', padding: '0.5rem 0.75rem' }}
            >
              <option value="all">All payment statuses</option>
              {PAYMENT_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
            <select
              className="admin-form-input"
              aria-label="Payment method filter"
              value={methodFilter}
              onChange={(e) => { setMethodFilter(e.target.value); resetPage() }}
              style={{ width: '160px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
            >
              <option value="all">All methods</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
            <select
              className="admin-form-input"
              aria-label="Reconciliation status filter"
              value={reconFilter}
              onChange={(e) => { setReconFilter(e.target.value); resetPage() }}
              style={{ width: '190px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
            >
              <option value="all">All reconciliation states</option>
              {RECONCILIATION_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
            <input
              className="admin-form-input"
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => { setFromDate(e.target.value); resetPage() }}
              style={{ width: '160px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
            />
            <input
              className="admin-form-input"
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => { setToDate(e.target.value); resetPage() }}
              style={{ width: '160px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
            />
          </div>

          {error && <div className="admin-error-alert" role="alert">{error}</div>}
          {detailLoading && <div className="admin-info-card">Loading transaction…</div>}

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Method</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Reconciliation</th>
                  <th>Flags</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan="10">Loading transactions…</td></tr>
                ) : transactions.length === 0 ? (
                  <tr><td colSpan="10">No payment transactions found.</td></tr>
                ) : (
                  transactions.map((txn) => (
                    <tr key={txn.id}>
                      <td><strong>{txn.reference || '—'}</strong></td>
                      <td>{txn.orderNumber || (txn.orderId ? txn.orderId.slice(-8).toUpperCase() : '—')}</td>
                      <td>{txn.customerEmail || txn.customerId || '—'}</td>
                      <td>{METHOD_LABELS[txn.method] || txn.method || '—'}</td>
                      <td>{formatAmount(txn.amount, txn.currency)}</td>
                      <td><span className={statusClass(txn.status)}>{PAYMENT_STATUS_LABELS[txn.status] || txn.status}</span></td>
                      <td><span className={statusClass(txn.reconciliationStatus)}>{STATUS_LABELS[txn.reconciliationStatus] || txn.reconciliationStatus}</span></td>
                      <td>{(txn.flags || []).length > 0 ? (txn.flags || []).map((f) => FLAG_LABELS[f] || f).join(', ') : '—'}</td>
                      <td>{txn.createdAt ? new Date(txn.createdAt).toLocaleDateString() : '—'}</td>
                      <td>
                        <button type="button" className="btn btn-sm btn-outline" onClick={() => openDetail(txn.id)}>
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