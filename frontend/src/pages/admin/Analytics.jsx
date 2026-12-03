import { useEffect, useState, useCallback } from 'react'
import { useAuth } from '../../hooks/useAuth'
import {
  getAnalyticsSummary as apiGetAnalyticsSummary,
  getAnalyticsOrdersOverTime as apiGetAnalyticsOrdersOverTime,
  getAnalyticsCategoryDistribution as apiGetAnalyticsCategoryDistribution,
  getAnalyticsTopSellingProducts as apiGetAnalyticsTopSellingProducts,
  getAnalyticsCustomerRegistrations as apiGetAnalyticsCustomerRegistrations,
  getAnalyticsLowStockProducts as apiGetAnalyticsLowStockProducts,
} from '../../services/adminService'
import { BarChart3, Users, CreditCard, Tag, AlertCircle, RefreshCw } from 'lucide-react'
import { SparklineChart } from '../../components/admin/SparklineChart'
import { StatCard } from '../../components/admin/StatCard'
import SEO from '../../components/seo/SEO'

const DATE_RANGE_OPTIONS = [
  { label: '7 days', value: '7d' },
  { label: '30 days', value: '30d' },
  { label: '90 days', value: '90d' },
]

function dateFromRange(range) {
  const now = new Date()
  if (range === '7d') return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  if (range === '30d') return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  if (range === '90d') return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  return null
}

export default function AdminAnalytics() {
  const { hasAdminPermission } = useAuth()
  const [dateRange, setDateRange] = useState('30d')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [summary, setSummary] = useState(null)
  const [ordersOverTime, setOrdersOverTime] = useState([])
  const [categoryDistribution, setCategoryDistribution] = useState([])
  const [topSelling, setTopSelling] = useState([])
  const [registrations, setRegistrations] = useState([])
  const [lowStock, setLowStock] = useState([])

  const loadAnalytics = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const from = dateFromRange(dateRange)
      const to = new Date().toISOString().split('T')[0]
      const [summaryRes, ordersRes, categoriesRes, topRes, regRes, lowRes] = await Promise.all([
        apiGetAnalyticsSummary({ from, to }),
        apiGetAnalyticsOrdersOverTime({ from, to, interval: 'day' }),
        apiGetAnalyticsCategoryDistribution(),
        apiGetAnalyticsTopSellingProducts({ from, to, limit: 10 }),
        apiGetAnalyticsCustomerRegistrations({ from, to }),
        apiGetAnalyticsLowStockProducts(),
      ])
      setSummary(summaryRes?.data || null)
      setOrdersOverTime(Array.isArray(ordersRes?.data) ? ordersRes.data : [])
      setCategoryDistribution(Array.isArray(categoriesRes?.data) ? categoriesRes.data : [])
      setTopSelling(Array.isArray(topRes?.data) ? topRes.data : [])
      setRegistrations(Array.isArray(regRes?.data) ? regRes.data : [])
      setLowStock(Array.isArray(lowRes?.data) ? lowRes.data : [])
    } catch (cause) {
      setError(cause.message || 'Analytics could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [dateRange])

  useEffect(() => {
    if (!hasAdminPermission('analytics:read')) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAnalytics()
  }, [hasAdminPermission, loadAnalytics])

  if (!hasAdminPermission('analytics:read')) {
    return (
      <div className="admin-page">
        <SEO title="Analytics | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Analytics</h1></div>
        <p>You do not have permission to view analytics.</p>
      </div>
    )
  }

  const s = summary || {}

  return (
    <div className="admin-page">
      <SEO title="Analytics | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Analytics</h1>
          <p>Store performance metrics and trends.</p>
        </div>
        <div className="admin-page-actions">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <label htmlFor="analytics-range" style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>Range</label>
            <select
              id="analytics-range"
              className="admin-form-input"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              style={{ width: '110px', padding: '0.5rem 0.75rem' }}
            >
              {DATE_RANGE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <button className="btn btn-secondary btn-sm" type="button" onClick={loadAnalytics} disabled={loading}>
              <RefreshCw size={16} aria-hidden="true" /> Refresh
            </button>
          </div>
        </div>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-stats-grid">
        <StatCard label="Total Products" value={s.products?.total ?? 0} icon={BarChart3} />
        <StatCard label="Active Products" value={s.products?.active ?? 0} icon={Tag} color="var(--color-success)" />
        <StatCard label="Total Orders" value={s.orders?.total ?? 0} icon={CreditCard} color="var(--color-primary-dark)" />
        <StatCard label="Revenue (NGN)" value={s.orders?.revenueKobo ?? 0} icon={Tag} color="var(--color-accent)" format="currency" />
        <StatCard label="Total Customers" value={s.customers?.total ?? 0} icon={Users} />
        <StatCard label="Low Stock" value={lowStock.length} icon={AlertCircle} color="var(--color-warning)" />
      </div>

      <div className="admin-grid admin-grid-2">
        <div className="admin-card">
          <h2>Orders Over Time</h2>
          <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {loading ? <p>Loading chart…</p> : (
              <SparklineChart
                data={ordersOverTime.map((d) => ({ value: d.count || 0, label: d._id }))}
                width={400}
                height={160}
              />
            )}
          </div>
        </div>
        <div className="admin-card">
          <h2>Category Distribution</h2>
          <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <SparklineChart
              data={categoryDistribution.map((d) => ({ value: d.count || 0, label: d._id }))}
              width={400}
              height={160}
              color="var(--color-success)"
            />
          </div>
        </div>
        <div className="admin-card">
          <h2>Customer Registrations</h2>
          <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <SparklineChart
              data={registrations.map((d) => ({ value: d.count || 0, label: d._id }))}
              width={400}
              height={160}
              color="var(--color-primary)"
            />
          </div>
        </div>
      </div>

      <div className="admin-grid admin-grid-2">
        <div className="admin-card">
          <h2>Top Selling Products</h2>
          <div className="admin-table-wrap" style={{ marginBottom: 0 }}>
            <table className="admin-table">
              <thead>
                <tr><th>Product</th><th>Units Sold</th><th>Orders</th></tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan="3">Loading…</td></tr>
                ) : topSelling.length === 0 ? (
                  <tr><td colSpan="3">No data.</td></tr>
                ) : (
                  topSelling.map((p) => (
                    <tr key={p._id}>
                      <td>{p.name || 'Unknown'}</td>
                      <td>{p.quantity ?? 0}</td>
                      <td>{p.orders ?? 0}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        <div className="admin-card">
          <h2>Low Stock Products</h2>
          <div className="admin-table-wrap" style={{ marginBottom: 0 }}>
            <table className="admin-table">
              <thead>
                <tr><th>Product</th><th>Quantity</th><th>Threshold</th></tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan="3">Loading…</td></tr>
                ) : lowStock.length === 0 ? (
                  <tr><td colSpan="3">No low stock items.</td></tr>
                ) : (
                  lowStock.map((p) => (
                    <tr key={p.id || p._id}>
                      <td>{p.name || 'Unknown'}</td>
                      <td>{p.inventory?.quantity ?? 0}</td>
                      <td>{p.inventory?.lowStockThreshold ?? 0}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="admin-info-card">
        <p>Revenue is reported in NGN (the base currency). All figures reflect the selected date range.</p>
      </div>
    </div>
  )
}
