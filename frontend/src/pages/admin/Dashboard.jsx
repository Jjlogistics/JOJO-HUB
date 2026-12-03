import { useEffect, useState, useCallback } from 'react'
import { useAuth } from '../../hooks/useAuth'
import {
  getAnalyticsSummary as apiGetAnalyticsSummary,
  getAnalyticsOrdersOverTime as apiGetAnalyticsOrdersOverTime,
  getAnalyticsCategoryDistribution as apiGetAnalyticsCategoryDistribution,
  getAnalyticsTopSellingProducts as apiGetAnalyticsTopSellingProducts,
  getAnalyticsLowStockProducts as apiGetAnalyticsLowStockProducts,
  getSupplierStats as apiGetSupplierStats,
} from '../../services/adminService'
import { Box, Users, CreditCard, Tag, AlertCircle, RefreshCw, Package, Building, RotateCcw, ShieldAlert, CheckCircle2, XCircle, ShieldCheck, Wallet, SearchCheck } from 'lucide-react'
import { SparklineChart } from '../../components/admin/SparklineChart'
import { StatCard } from '../../components/admin/StatCard'
import { getAdminRefundStats } from '../../services/refundApi'
import { getAdminDisputeStats } from '../../services/disputeApi'
import { getPaymentReconciliationStats } from '../../services/paymentReconciliationApi'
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

export default function AdminDashboard() {
  const { isAdminAuthenticated, admin, isSuperAdmin, hasAdminPermission } = useAuth()
  const [dateRange, setDateRange] = useState('30d')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

const [summary, setSummary] = useState(null)
const [ordersOverTime, setOrdersOverTime] = useState([])
const [categoryDistribution, setCategoryDistribution] = useState([])
const [topSelling, setTopSelling] = useState([])
const [lowStock, setLowStock] = useState([])
const [supplierStats, setSupplierStats] = useState(null)
const [refundStats, setRefundStats] = useState(null)
const [disputeStats, setDisputeStats] = useState(null)
const [paymentStats, setPaymentStats] = useState(null)

  const canRefunds = hasAdminPermission('refunds:read')
  const canDisputes = hasAdminPermission('disputes:read')
  const canPayments = hasAdminPermission('payments:read')

  const loadSupportStats = useCallback(async () => {
    const tasks = []
    if (canRefunds) tasks.push(getAdminRefundStats().then((r) => setRefundStats(r || null)).catch(() => {}))
    if (canDisputes) tasks.push(getAdminDisputeStats().then((r) => setDisputeStats(r || null)).catch(() => {}))
    if (canPayments) tasks.push(getPaymentReconciliationStats().then((r) => setPaymentStats(r || null)).catch(() => {}))
    await Promise.all(tasks)
  }, [canRefunds, canDisputes, canPayments])

  const loadAnalytics = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const from = dateFromRange(dateRange)
      const to = new Date().toISOString().split('T')[0]
      const [summaryRes, ordersRes, categoriesRes, topRes, lowRes, supplierStatsRes] = await Promise.all([
        apiGetAnalyticsSummary({ from, to }),
        apiGetAnalyticsOrdersOverTime({ from, to, interval: 'day' }),
        apiGetAnalyticsCategoryDistribution(),
        apiGetAnalyticsTopSellingProducts({ from, to, limit: 8 }),
        apiGetAnalyticsLowStockProducts(),
        apiGetSupplierStats(),
      ])
      setSummary(summaryRes?.data || null)
      setOrdersOverTime(Array.isArray(ordersRes?.data) ? ordersRes.data : [])
      setCategoryDistribution(Array.isArray(categoriesRes?.data) ? categoriesRes.data : [])
      setTopSelling(Array.isArray(topRes?.data) ? topRes.data : [])
      setLowStock(Array.isArray(lowRes?.data) ? lowRes.data : [])
      setSupplierStats(supplierStatsRes?.data || null)
    } catch (cause) {
      setError(cause.message || 'Analytics could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [dateRange])

  useEffect(() => {
    if (!isAdminAuthenticated) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAnalytics()
  }, [isAdminAuthenticated, loadAnalytics])

  useEffect(() => {
    if (!isAdminAuthenticated) return
    loadSupportStats()
  }, [isAdminAuthenticated, loadSupportStats])

  if (!isAdminAuthenticated) {
    return (
      <div className="admin-page">
        <SEO title="Dashboard | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Dashboard</h1></div>
        <p className="admin-info-card">Administrator sign-in required.</p>
      </div>
    )
  }

  if (!hasAdminPermission('analytics:read')) {
    return (
      <div className="admin-page">
        <SEO title="Dashboard | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Dashboard</h1></div>
        <p>You do not have permission to view analytics.</p>
      </div>
    )
  }

  const s = summary || {}
  return (
    <div className="admin-page">
      <SEO title="Dashboard | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <div>
          <h1>Dashboard</h1>
          <p>Administrator overview for JOJO HUB.</p>
        </div>
        <div className="admin-page-actions">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <label htmlFor="date-range" style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>Range</label>
            <select
              id="date-range"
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
        <StatCard label="Total Products" value={s.products?.total ?? 0} icon={Box} />
        <StatCard label="Active Products" value={s.products?.active ?? 0} icon={Package} color="var(--color-success)" />
        <StatCard label="Total Orders" value={s.orders?.total ?? 0} icon={CreditCard} color="var(--color-primary-dark)" />
        <StatCard label="Revenue (NGN)" value={s.orders?.revenueKobo ?? 0} icon={Tag} color="var(--color-accent)" format="currency" />
        <StatCard label="Total Customers" value={s.customers?.total ?? 0} icon={Users} />
        <StatCard label="Low Stock" value={lowStock.length} icon={AlertCircle} color="var(--color-warning)" />
      </div>

      <div className="admin-stats-grid">
        <StatCard label="Total Suppliers" value={supplierStats?.total ?? 0} icon={Building} />
        <StatCard label="Active Suppliers" value={supplierStats?.active ?? 0} icon={Package} color="var(--color-success)" />
        <StatCard label="Pending Verification" value={supplierStats?.pendingVerification ?? 0} icon={AlertCircle} color="var(--color-warning)" />
        <StatCard label="Approved Suppliers" value={supplierStats?.approved ?? 0} icon={CreditCard} color="var(--color-primary-dark)" />
        <StatCard label="Suspended Suppliers" value={supplierStats?.suspended ?? 0} icon={Tag} color="var(--color-error)" />
      </div>

      {(canRefunds || canDisputes) && (
        <div className="admin-stats-grid">
          {canRefunds && (
            <>
              <StatCard label="Total Refunds" value={refundStats?.total ?? 0} icon={RotateCcw} />
              <StatCard label="Pending Refunds" value={refundStats?.pending ?? 0} icon={AlertCircle} color="var(--color-warning)" />
              <StatCard label="Approved Refunds" value={refundStats?.approved ?? 0} icon={CheckCircle2} color="var(--color-success)" />
              <StatCard label="Rejected Refunds" value={refundStats?.rejected ?? 0} icon={XCircle} color="var(--color-error)" />
            </>
          )}
          {canDisputes && (
            <>
              <StatCard label="Open Disputes" value={disputeStats?.open ?? 0} icon={ShieldAlert} color="var(--color-warning)" />
              <StatCard label="Resolved Disputes" value={disputeStats?.resolved ?? 0} icon={ShieldCheck} color="var(--color-success)" />
            </>
          )}
        </div>
      )}

      {canPayments && (
        <div className="admin-stats-grid">
          <StatCard label="Payment Records" value={paymentStats?.total ?? 0} icon={Wallet} color="var(--color-primary-dark)" />
          <StatCard label="Successful Payments" value={paymentStats?.successful ?? 0} icon={CheckCircle2} color="var(--color-success)" />
          <StatCard label="Pending Payments" value={paymentStats?.pending ?? 0} icon={AlertCircle} color="var(--color-warning)" />
          <StatCard label="Failed Payments" value={paymentStats?.failed ?? 0} icon={XCircle} color="var(--color-error)" />
          <StatCard label="Reconciled" value={paymentStats?.reconciled ?? 0} icon={ShieldCheck} color="var(--color-success)" />
          <StatCard label="Unmatched" value={paymentStats?.unmatched ?? 0} icon={ShieldAlert} color="var(--color-warning)" />
          <StatCard label="Under Investigation" value={paymentStats?.underInvestigation ?? 0} icon={SearchCheck} color="var(--color-accent)" />
        </div>
      )}

      <div className="admin-grid admin-grid-2">
        <div className="admin-card">
          <h2>Orders Over Time</h2>
          <div style={{ height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {loading ? <p>Loading chart…</p> : (
              <SparklineChart data={ordersOverTime.map((d) => ({ value: d.count || 0, label: d._id }))} />
            )}
          </div>
        </div>
        <div className="admin-card">
          <h2>Category Distribution</h2>
          <div className="admin-sparkline-wrap" style={{ height: 120, width: '100%' }}>
            <SparklineChart data={categoryDistribution.map((d) => ({ value: d.count || 0, label: d._id }))} color="var(--color-success)" />
          </div>
        </div>
      </div>

      <div className="admin-grid admin-grid-2">
        <div className="admin-card">
          <h2>Top Selling Products</h2>
          <div className="admin-table-wrap" style={{ marginBottom: 0 }}>
            <table className="admin-table">
              <thead>
                <tr><th>Product</th><th>Units</th><th>Orders</th></tr>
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

      <div className="admin-dashboard-section">
        <h2>Administrator Profile</h2>
        <div className="admin-profile-card">
          <div className="admin-profile-field">
            <span className="admin-profile-label">Email</span>
            <span className="admin-profile-value">{admin?.email || '—'}</span>
          </div>
          <div className="admin-profile-field">
            <span className="admin-profile-label">Role</span>
            <span className="admin-profile-value">{admin?.role || 'ADMIN'}</span>
          </div>
          <div className="admin-profile-field">
            <span className="admin-profile-label">Permissions</span>
            <span className="admin-profile-value">
              {Array.isArray(admin?.permissions) && admin.permissions.length > 0
                ? admin.permissions.join(', ')
                : 'None'}
            </span>
          </div>
          {isSuperAdmin() && (
            <div className="admin-profile-field">
              <span className="admin-profile-label">Super Admin</span>
              <span className="admin-profile-value admin-super-admin-badge">Yes</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
