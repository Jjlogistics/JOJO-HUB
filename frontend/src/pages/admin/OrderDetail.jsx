import { useCallback, useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import {
  getOrder as apiGetOrder,
  updateOrder as apiUpdateOrder,
  getOrderTransitions as apiGetOrderTransitions,
} from '../../services/adminService'
import { ArrowLeft, Save } from 'lucide-react'
import SEO from '../../components/seo/SEO'

const TRANSITION_LABELS = {
  created: 'Created',
  pending_payment: 'Pending Payment',
  paid: 'Paid',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  expired: 'Expired',
  failed: 'Failed',
  refunded: 'Refunded',
}

export default function AdminOrderDetail() {
  const { orderId } = useParams()
  const { hasAdminPermission } = useAuth()
  const navigate = useNavigate()
  const [order, setOrder] = useState(null)
  const [allowedTransitions, setAllowedTransitions] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [reloadToken, setReloadToken] = useState(0)

  const [newStatus, setNewStatus] = useState('')
  const [notes, setNotes] = useState('')

  const canReadOrders = hasAdminPermission('orders:read')

  // Loading runs inside the effect so the component body stays free of
  // synchronous state updates. The guard prevents a response for a previous
  // order id from overwriting the currently displayed order.
  useEffect(() => {
    if (!canReadOrders) return undefined
    let active = true
    const isActive = () => active
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const [orderRes, transitionsRes] = await Promise.all([
          apiGetOrder(orderId),
          apiGetOrderTransitions(orderId),
        ])
        if (!isActive()) return
        const data = orderRes?.data
        setOrder(data)
        const transitionsPayload = transitionsRes?.data
        const allowed = Array.isArray(transitionsPayload?.allowedTransitions)
          ? transitionsPayload.allowedTransitions.map((t) => (typeof t === 'string' ? t : t?.to)).filter(Boolean)
          : Array.isArray(transitionsPayload)
            ? transitionsPayload.map((t) => (typeof t === 'string' ? t : t?.to)).filter(Boolean)
            : []
        setAllowedTransitions(allowed)
        if (data) setNewStatus(data.status || '')
      } catch (cause) {
        if (!isActive()) return
        setError(cause.message || 'Order could not be loaded.')
      } finally {
        if (isActive()) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canReadOrders, orderId, reloadToken])

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1)
  }, [])

  async function handleUpdate(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const payload = { status: newStatus }
      if (notes.trim()) payload.notes = notes.trim()
      const response = await apiUpdateOrder(orderId, payload)
      setOrder(response?.data || order)
      setMessage('Order updated.')
      setNotes('')
      reload()
    } catch (cause) {
      setError(cause.message || 'Order could not be updated.')
    } finally {
      setSaving(false)
    }
  }

  if (!canReadOrders) {
    return (
      <div className="admin-page">
        <SEO title="Order | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Order</h1></div>
        <p>You do not have permission to view orders.</p>
      </div>
    )
  }

  if (loading) return (
    <div className="admin-page"><SEO title="Order | JOJO HUB Admin" robots="noindex,nofollow" /><p>Loading order…</p></div>
  )

  // A missing order means the record is gone; a failed load means the record
  // could not be read. Redirecting on both would hide the real reason, so only
  // a successful load that produced nothing navigates away.
  if (!order && error) {
    return (
      <div className="admin-page">
        <SEO title="Order | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Order</h1></div>
        <div className="admin-error-alert" role="alert">{error}</div>
        <button className="btn btn-secondary btn-sm" type="button" onClick={reload}>
          Try again
        </button>
      </div>
    )
  }

  if (!order) {
    navigate('/admin/orders')
    return null
  }

  const canWrite = hasAdminPermission('orders:write')
  const isTerminal = ['cancelled', 'expired', 'refunded', 'failed'].includes(order.status)

  return (
    <div className="admin-page">
      <SEO title={`Order ${order.id} | JOJO HUB Admin`} robots="noindex,nofollow" />
      <div className="admin-page-header">
        <button className="btn btn-secondary btn-sm" type="button" onClick={() => navigate('/admin/orders')}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to orders
        </button>
        <h1>Order {order.id}</h1>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}
      {message && <div className="admin-success-alert" role="status">{message}</div>}

      <div className="admin-grid admin-grid-2">
        <div className="admin-card">
          <h2>Order Details</h2>
          <dl className="admin-detail-list">
            <div className="admin-detail-row">
              <dt>Order ID</dt><dd>{order.id}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Customer ID</dt><dd>{order.customerId || '—'}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Status</dt>
              <dd>
                <span className={`admin-badge admin-badge-${order.status || 'pending_payment'}`}>
                  {TRANSITION_LABELS[order.status] || order.status || 'pending_payment'}
                </span>
              </dd>
            </div>
            <div className="admin-detail-row">
              <dt>Payment Status</dt>
              <dd className="admin-read-only">{order.paymentStatus || 'unpaid'}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Total Amount</dt>
              <dd>{order.totalAmount != null ? (order.totalAmount / 100).toLocaleString('en-NG', { style: 'currency', currency: 'NGN' }) : '—'}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Created At</dt><dd>{order.createdAt ? new Date(order.createdAt).toLocaleString() : '—'}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Updated At</dt><dd>{order.updatedAt ? new Date(order.updatedAt).toLocaleString() : '—'}</dd>
            </div>
          </dl>
        </div>

        <div className="admin-card">
          <h2>Update Order Status</h2>
          {isTerminal ? (
            <p className="admin-read-only">This order is in a terminal status ({TRANSITION_LABELS[order.status]}). No further transitions are available.</p>
          ) : canWrite ? (
            <form className="admin-form" onSubmit={handleUpdate}>
              <div className="admin-form-field">
                <label htmlFor="order-new-status">New Status</label>
                <select
                  id="order-new-status"
                  className="admin-form-input"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  disabled={saving}
                >
                  <option value="">Select a status</option>
                  {allowedTransitions.map((target) => (
                    <option key={target} value={target}>
                      {TRANSITION_LABELS[target] || target}
                    </option>
                  ))}
                </select>
                <p className="admin-form-hint">Only valid transitions are shown. Payment status is managed by the payment system and cannot be changed here.</p>
              </div>
              <div className="admin-form-field">
                <label htmlFor="order-update-notes">Notes (optional)</label>
                <textarea
                  id="order-update-notes"
                  className="admin-form-input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  disabled={saving}
                  placeholder="Add a note about this status change"
                />
              </div>
              <button
                className="btn btn-primary"
                type="button"
                disabled={saving || !newStatus || !canWrite}
                onClick={() => handleUpdate(new Event('submit'))}
              >
                {saving ? 'Updating…' : <><Save size={16} aria-hidden="true" /> Update Order</>}
              </button>
              <button className="btn btn-outline" type="button" onClick={reload}>
                Refresh
              </button>
            </form>
          ) : (
            <p>You do not have permission to update orders.</p>
          )}
        </div>
      </div>
    </div>
  )
}