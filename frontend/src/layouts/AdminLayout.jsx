import { Outlet, useNavigate, useLocation, Link } from 'react-router-dom'
import { useEffect } from 'react'
import { LogOut, LayoutDashboard, Box, Package, BarChart3, Users, CreditCard, Tag, Activity, Shield, Settings, AreaChart, Ticket, Truck, RotateCcw, ShieldAlert, Wallet, History, SearchCheck } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

const ADMIN_NAV_ITEMS = [
  { path: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: null },
  { path: '/admin/products', label: 'Products', icon: Box, permission: 'products:read' },
  { path: '/admin/categories', label: 'Categories', icon: Package, permission: 'categories:read' },
  { path: '/admin/inventory', label: 'Inventory', icon: BarChart3, permission: 'inventory:read' },
  { path: '/admin/customers', label: 'Customers', icon: Users, permission: 'customers:read' },
  { path: '/admin/orders', label: 'Orders', icon: CreditCard, permission: 'orders:read' },
  { path: '/admin/promotions', label: 'Promotions', icon: Tag, permission: 'promotions:read' },
  { path: '/admin/activity', label: 'Activity Log', icon: Activity, permission: 'activity:read' },
  { path: '/admin/analytics', label: 'Analytics', icon: AreaChart, permission: 'analytics:read' },
  { path: '/admin/support/tickets', label: 'Support tickets', icon: Ticket, permission: 'tickets:read' },
  { path: '/admin/refunds', label: 'Refunds', icon: RotateCcw, permission: 'refunds:read' },
  { path: '/admin/disputes', label: 'Disputes', icon: ShieldAlert, permission: 'disputes:read' },
  { path: '/admin/payment-transactions', label: 'Payment transactions', icon: Wallet, permission: 'payments:read' },
  { path: '/admin/reconciliation-history', label: 'Reconciliation history', icon: History, permission: 'payments:read' },
  { path: '/admin/investigations', label: 'Investigations', icon: SearchCheck, permission: 'payments:read' },
  { path: '/admin/suppliers', label: 'Suppliers', icon: Truck, permission: 'suppliers:read' },
  { path: '/admin/aliexpress/import', label: 'Import from AliExpress', icon: Package, permission: 'suppliers:write' },
  { path: '/admin/settings', label: 'Settings', icon: Settings, permission: 'settings:read' },
  { path: '/admin/administrators', label: 'Administrators', icon: Shield, permission: 'admins:read' },
]

export default function AdminLayout() {
  const { isAdminAuthenticated, adminLoading, adminSignOut, admin, hasAdminPermission } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (!adminLoading && !isAdminAuthenticated) {
      navigate('/admin/login', { replace: true })
    }
  }, [adminLoading, isAdminAuthenticated, navigate])

  if (adminLoading) {
    return <div className="admin-page"><p>Checking administrator session...</p></div>
  }

  if (!isAdminAuthenticated) return null

  const navItems = ADMIN_NAV_ITEMS.filter((item) => !item.permission || hasAdminPermission(item.permission))

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <span className="admin-brand-text">JOJO HUB</span>
          <span className="admin-brand-sub">Admin</span>
        </div>
        <nav className="admin-nav" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = location.pathname === item.path || location.pathname.startsWith(item.path + '/')
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`admin-nav-item${active ? ' is-active' : ''}`}
              >
                <Icon size={18} aria-hidden="true" className="admin-nav-icon" />
                <span className="admin-nav-label">{item.label}</span>
              </Link>
            )
          })}
        </nav>
        <div className="admin-sidebar-footer">
          <div className="admin-user-card">
            <div className="admin-user-info">
              <div className="admin-user-name">{admin?.email || 'Administrator'}</div>
              <div className="admin-user-role">{admin?.role || 'ADMIN'}</div>
            </div>
          </div>
          <button className="admin-signout-btn" type="button" onClick={adminSignOut}>
            <LogOut size={16} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
      <div className="admin-body">
        <header className="admin-header">
          <div className="admin-header-actions">
            <span className="admin-header-user">{admin?.email}</span>
          </div>
        </header>
        <main className="admin-main">
          <Outlet />
        </main>
      </div>
    </div>
  )
}