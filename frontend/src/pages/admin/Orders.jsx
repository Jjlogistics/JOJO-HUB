import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { listOrders as apiListOrders } from '../../services/adminService'
import { RefreshCw, Search } from 'lucide-react'
import SEO from '../../components/seo/SEO'

const STATUS_OPTIONS = ['created', 'pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'expired', 'failed', 'refunded']
const PAYMENT_STATUS_OPTIONS = ['unpaid', 'paid', 'processing', 'failed', 'expired', 'cancelled', 'refunded']

export default function AdminOrders() {
  const { hasAdminPermission } = useAuth()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 })
  // The page we request from the server. Kept separate from pagination.page
  // (which reflects the server's reported page) so adopting the server page
  // does not re-trigger the loader effect.
  const [requestedPage, setRequestedPage] = useState(1)
  const [reloadToken, setReloadToken] = useState(0)

  const canReadOrders = hasAdminPermission('orders:read')

  // The loader is invoked from the effect only. Its guard discards a response
  // that arrives after the filters changed or the page unmounted, so a slow
  // earlier query cannot overwrite the current result set.
  useEffect(() => {
    if (!canReadOrders) return undefined
    let active = true
    const isActive = () => active
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const params = { page: requestedPage, limit: pagination.limit }
        if (statusFilter !== 'all') params.status = statusFilter
        if (paymentFilter !== 'all') params.paymentStatus = paymentFilter
        if (search) params.customerId = search
        const response = await apiListOrders(params)
        if (!isActive()) return
        setOrders(Array.isArray(response?.data) ? response.data : [])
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
        setError(cause.message || 'Orders could not be loaded.')
      } finally {
        if (isActive()) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canReadOrders, requestedPage, pagination.limit, statusFilter, paymentFilter, search, reloadToken])

  const refresh = useCallback(() => {
    setReloadToken((token) => token + 1)
  }, [])

  if (!canReadOrders) {
    return (
      <div className="admin-page">
        <SEO title="Orders | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Orders</h1></div>
        <p>You do not have permission to view orders.</p>
      </div>
    )
  }

  const filtered = orders.filter((o) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    return String(o.id || '').toLowerCase().includes(term) || String(o.customerId || '').toLowerCase().includes(term)
  })

  return (
    <div className="admin-page">
      <SEO title="Orders | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Orders</h1>
          <p>View and manage customer orders.</p>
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
          aria-label="Search orders"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          placeholder="Search orders by ID or customer"
        />
        <select
          className="admin-form-input"
          aria-label="Status filter"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          style={{ width: '150px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
        >
          <option value="all">All statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1).replace('_', ' ')}</option>
          ))}
        </select>
        <select
          className="admin-form-input"
          aria-label="Payment status filter"
          value={paymentFilter}
          onChange={(e) => { setPaymentFilter(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          style={{ width: '140px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
        >
          <option value="all">All payment statuses</option>
          {PAYMENT_STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
          ))}
        </select>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Customer ID</th>
              <th>Status</th>
              <th>Payment Status</th>
              <th>Total Amount</th>
              <th>Created At</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7">Loading orders…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="7">No orders found.</td></tr>
            ) : (
              filtered.map((order) => (
                <tr key={order.id}>
                  <td>{order.id}</td>
                  <td>{order.customerId || '—'}</td>
                  <td>
                    <span className={`admin-badge admin-badge-${order.status || 'pending_payment'}`}>
                      {order.status || 'pending_payment'}
                    </span>
                  </td>
                  <td>{order.paymentStatus || 'unpaid'}</td>
                  <td>{order.totalAmount != null ? (order.totalAmount / 100).toLocaleString('en-NG', { style: 'currency', currency: 'NGN' }) : '—'}</td>
                  <td>{order.createdAt ? new Date(order.createdAt).toLocaleDateString() : '—'}</td>
                  <td>
                    <a href={`/admin/orders/${order.id}`} className="btn btn-sm btn-outline" type="button">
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