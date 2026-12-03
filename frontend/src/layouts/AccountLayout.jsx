import { useState, useRef, useEffect } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Bell,
  ClipboardList,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPinned,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShoppingBag,
  UserRound,
  X,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { getAuthErrorMessage } from '../utils/authErrors'

const navigationSections = [
  {
    label: 'Account',
    items: [
      { to: '/account', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/wishlist', label: 'Wishlist', icon: Heart },
      { to: '/account/notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    label: 'Orders & Purchases',
    items: [
      { to: '/account/orders', label: 'My Orders', icon: ClipboardList },
    ],
  },
  {
    label: 'Returns & Disputes',
    items: [
      { to: '/account/refunds', label: 'Refunds', icon: RotateCcw },
      { to: '/account/disputes', label: 'Disputes', icon: ShieldAlert },
    ],
  },
  {
    label: 'Account Settings',
    items: [
      { to: '/account/addresses', label: 'Saved Addresses', icon: MapPinned },
      { to: '/account/settings', label: 'Account Settings', icon: Settings },
    ],
  },
]

export default function AccountLayout() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [signoutError, setSignoutError] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const sidebarRef = useRef(null)

  const displayNameParts = (user?.displayName || '')
    .split(' ')
    .filter(Boolean)
  const customerName = user?.displayName?.trim() || user?.email || ''
  const avatarInitials = displayNameParts.length > 1
    ? `${displayNameParts[0][0]}${displayNameParts.at(-1)[0]}`.toUpperCase()
    : (customerName[0] || '').toUpperCase()

  async function handleSignOut() {
    if (isSigningOut) return
    setIsSigningOut(true)
    setSignoutError('')

    try {
      await signOut()
      navigate('/', { replace: true })
    } catch (error) {
      setSignoutError(getAuthErrorMessage(error))
    } finally {
      setIsSigningOut(false)
    }
  }

  function openSidebar() {
    setSidebarOpen(true)
  }

  function closeSidebar() {
    setSidebarOpen(false)
  }

  useEffect(() => {
    if (!sidebarOpen) return

    const body = document.body
    const root = document.documentElement
    const previousActiveElement = document.activeElement
    const scrollY = window.scrollY
    const originalBodyStyles = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
    }
    const originalRootOverflow = root.style.overflow

    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
    body.style.overflow = 'hidden'
    root.style.overflow = 'hidden'

    requestAnimationFrame(() => {
      sidebarRef.current?.focus()
    })

    return () => {
      Object.assign(body.style, originalBodyStyles)
      root.style.overflow = originalRootOverflow
      if (window.scrollY !== scrollY) window.scrollTo(0, scrollY)
      if (previousActiveElement instanceof HTMLElement && previousActiveElement.isConnected) {
        previousActiveElement.focus()
      }
    }
  }, [sidebarOpen])

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && sidebarOpen) {
        closeSidebar()
        return
      }
      if (e.key !== 'Tab' || !sidebarOpen) return

      const panel = sidebarRef.current
      if (!panel) return

      const focusable = Array.from(
        panel.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute('hidden'))

      if (focusable.length === 0) {
        e.preventDefault()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (e.shiftKey) {
        if (
          document.activeElement === first ||
          !panel.contains(document.activeElement)
        ) {
          e.preventDefault()
          last.focus()
        }
      } else if (
        document.activeElement === last ||
        !panel.contains(document.activeElement)
      ) {
        e.preventDefault()
        first.focus()
      }
    }

    if (sidebarOpen) {
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [sidebarOpen])

  return (
  <div className="account-layout">
    <button
      type="button"
      className="account-sidebar-toggle"
      onClick={openSidebar}
      aria-label="Open account navigation"
      aria-expanded={sidebarOpen}
      aria-controls="account-sidebar"
    >
      <LayoutDashboard size={20} aria-hidden="true" />
      <span>My Account</span>
    </button>

    <aside
      id="account-sidebar"
      ref={sidebarRef}
      className={`account-sidebar${sidebarOpen ? ' open' : ''}`}
      role={sidebarOpen ? 'dialog' : 'complementary'}
      aria-modal={sidebarOpen ? 'true' : undefined}
      aria-label="Account navigation"
      tabIndex={-1}
    >
    <div className="sidebar-header">
      <div className="sidebar-user">
          <div className="sidebar-avatar" aria-hidden="true">
            {user?.photoURL ? (
              <img src={user.photoURL} alt="" />
            ) : avatarInitials ? (
              <span>{avatarInitials}</span>
            ) : (
              <UserRound size={22} />
            )}
          </div>
          <div className="sidebar-user-info">
            <p className="sidebar-user-name">{customerName || 'Customer'}</p>
            {user?.email && <p className="sidebar-user-email">{user.email}</p>}
          </div>
        </div>
        <h2 className="sidebar-title">My Account</h2>
        <button
          type="button"
          className="sidebar-close"
          onClick={closeSidebar}
          aria-label="Close account navigation"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <nav className="account-nav" aria-label="Account navigation">
        {navigationSections.map((section) => (
          <div key={section.label} className="account-nav-section">
            <h3 className="account-nav-section-title" aria-hidden="true">{section.label}</h3>
            {section.items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/account'}
                className={({ isActive }) => `account-link${isActive ? ' active' : ''}`}
                onClick={closeSidebar}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
                <span className="account-link-indicator" aria-hidden="true" />
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-divider" role="separator" />

      <div className="sidebar-signout-group">
        <button
          type="button"
          className="sidebar-signout"
          onClick={handleSignOut}
          disabled={isSigningOut}
          aria-busy={isSigningOut}
        >
          {isSigningOut ? (
            <>
              <span className="auth-spinner auth-spinner--small" aria-hidden="true" />
              Signing out…
            </>
          ) : (
            <>
              <LogOut size={16} aria-hidden="true" />
              Sign out
            </>
          )}
        </button>
        {signoutError && (
          <p className="form-error sidebar-signout-error" role="alert">
            {signoutError}
          </p>
        )}
      </div>

      <Link className="account-sidebar-shop" to="/shop" onClick={closeSidebar}>
        <ShoppingBag size={16} aria-hidden="true" />
        Continue shopping
      </Link>
      </aside>

      <main className="account-panel" role="main">
        <Outlet />
      </main>

      {sidebarOpen && (
        <button
          type="button"
          className="account-sidebar-overlay"
          onClick={closeSidebar}
          aria-label="Close account navigation"
          tabIndex={-1}
        />
      )}
    </div>
  )
}