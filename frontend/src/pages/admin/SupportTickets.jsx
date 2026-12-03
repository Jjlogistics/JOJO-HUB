import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Search } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useAuth } from '../../hooks/useAuth'
import {
  listAdminTickets,
  TICKET_CATEGORIES,
  TICKET_STATUSES,
} from '../../services/ticketApi'

const CATEGORY_LABELS = Object.fromEntries(TICKET_CATEGORIES.map((c) => [c.value, c.label]))
const STATUS_LABELS = Object.fromEntries(TICKET_STATUSES.map((s) => [s.value, s.label]))

function statusClass(status) {
  return `admin-badge admin-badge-${status}`
}

export default function AdminSupportTickets() {
  const { hasAdminPermission } = useAuth()
  const canRead = hasAdminPermission('tickets:read')

  const [tickets, setTickets] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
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
        if (categoryFilter !== 'all') params.category = categoryFilter
        if (search) params.search = search
        const response = await listAdminTickets(params)
        if (!isActive()) return
        setTickets(Array.isArray(response?.data) ? response.data : [])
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
        setError(cause.message || 'Tickets could not be loaded.')
      } finally {
        if (isActive()) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canRead, requestedPage, pagination.limit, statusFilter, categoryFilter, search, reloadToken])

  const refresh = useCallback(() => setReloadToken((token) => token + 1), [])

  if (!canRead) {
    return (
      <div className="admin-page">
        <SEO title="Support tickets | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Support tickets</h1></div>
        <p>You do not have permission to view support tickets.</p>
      </div>
    )
  }

  const filtered = tickets.filter((t) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    return String(t.ticketNumber || t.id || '').toLowerCase().includes(term)
      || String(t.subject || '').toLowerCase().includes(term)
      || String(t.customerEmail || '').toLowerCase().includes(term)
  })

  return (
    <div className="admin-page">
      <SEO title="Support tickets | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Support tickets</h1>
          <p>View and manage all customer support tickets.</p>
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
          aria-label="Search tickets"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          placeholder="Search by ticket number, subject, or customer"
        />
        <select
          className="admin-form-input"
          aria-label="Status filter"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          style={{ width: '150px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
        >
          <option value="all">All statuses</option>
          {TICKET_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {STATUS_LABELS[s.value] || s.value}
            </option>
          ))}
        </select>
        <select
          className="admin-form-input"
          aria-label="Category filter"
          value={categoryFilter}
          onChange={(e) => { setCategoryFilter(e.target.value); setRequestedPage(1); setPagination({ ...pagination, page: 1 }) }}
          style={{ width: '160px', marginLeft: 'var(--space-2)', padding: '0.5rem 0.75rem' }}
        >
          <option value="all">All categories</option>
          {TICKET_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Ticket</th>
              <th>Customer</th>
              <th>Subject</th>
              <th>Category</th>
              <th>Status</th>
              <th>Priority</th>
              <th>Updated</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="8">Loading tickets…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="8">No tickets found.</td></tr>
            ) : (
              filtered.map((ticket) => (
                <tr key={ticket.id}>
                  <td>
                    <strong>{ticket.ticketNumber || ticket.id}</strong>
                  </td>
                  <td>
                    <div><strong>{ticket.customerEmail || '—'}</strong></div>
                    <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>{ticket.customerId || '—'}</div>
                  </td>
                  <td>{ticket.subject || '—'}</td>
                  <td>
                    <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                      {CATEGORY_LABELS[ticket.category] || ticket.category || '—'}
                    </span>
                  </td>
                  <td>
                    <span className={`${statusClass(ticket.status)}`}>
                      {STATUS_LABELS[ticket.status] || ticket.status}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.875rem' }}>
                      {ticket.priority ? ticket.priority.charAt(0).toUpperCase() + ticket.priority.slice(1) : '—'}
                    </span>
                  </td>
                  <td>{ticket.updatedAt ? new Date(ticket.updatedAt).toLocaleDateString() : '—'}</td>
                  <td>
                    <a href={`/admin/support/tickets/${ticket.id}`} className="btn btn-sm btn-outline" type="button">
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
