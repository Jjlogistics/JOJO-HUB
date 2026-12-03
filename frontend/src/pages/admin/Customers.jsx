import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { listCustomers as apiListCustomers } from '../../services/adminService'
import { RefreshCw, Search } from 'lucide-react'
import SEO from '../../components/seo/SEO'

export default function AdminCustomers() {
  const { hasAdminPermission } = useAuth()
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!hasAdminPermission('customers:read')) return
    loadCustomers()
  }, [hasAdminPermission])

  async function loadCustomers() {
    setLoading(true)
    setError('')
    try {
      const response = await apiListCustomers()
      setCustomers(Array.isArray(response?.data) ? response.data : [])
    } catch (cause) {
      setError(cause.message || 'Customers could not be loaded.')
    } finally {
      setLoading(false)
    }
  }

  if (!hasAdminPermission('customers:read')) {
    return (
      <div className="admin-page">
        <SEO title="Customers | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Customers</h1></div>
        <p>You do not have permission to view customers.</p>
      </div>
    )
  }

  const filtered = customers.filter((c) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    return String(c.email || '').toLowerCase().includes(term) || String(c.name || '').toLowerCase().includes(term)
  })

  return (
    <div className="admin-page">
      <SEO title="Customers | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Customers</h1>
          <p>View and manage customer accounts.</p>
        </div>
        <div className="admin-page-actions">
          <button className="btn btn-secondary" type="button" onClick={loadCustomers} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      <div className="admin-search-bar">
        <Search size={16} aria-hidden="true" />
        <input
          className="admin-search-input"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customers by email or name"
        />
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Email</th>
              <th>Name</th>
              <th>Role</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6">Loading customers…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="6">No customers found.</td></tr>
            ) : (
              filtered.map((customer) => (
                <tr key={customer.id}>
                  <td>{customer.id}</td>
                  <td>{customer.email}</td>
                  <td>{customer.name || customer.displayName || '—'}</td>
                  <td>{customer.role || 'customer'}</td>
                  <td>
                    <a href={`/admin/customers/${customer.id}`} className="btn btn-sm btn-outline" type="button">
                      View
                    </a>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
