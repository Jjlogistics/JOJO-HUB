import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { ArrowLeft, LogOut, PackageCheck, Settings, Star, MapPinned } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { getAuthErrorMessage } from '../utils/authErrors'

const sections = [
  { to: '/account', label: 'Overview', icon: PackageCheck },
  { to: '/account/orders', label: 'Orders', icon: PackageCheck },
  { to: '/account/addresses', label: 'Addresses', icon: MapPinned },
  { to: '/account/reviews', label: 'Reviews', icon: Star },
  { to: '/account/settings', label: 'Settings', icon: Settings },
]

export default function AccountLayout() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [signoutError, setSignoutError] = useState('')

  async function handleSignOut() {
    // Guard against duplicate submissions while the
    // Firebase sign-out request is in progress.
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

  return (
    <main className="account-layout">
      <aside className="account-sidebar">
        <div className="sidebar-header">
            <button type="button" className="back-link" aria-label="Go back" onClick={() => navigate(-1)}>
            <ArrowLeft size={16} />
            Back
          </button>
        </div>

        <nav className="account-nav" aria-label="Account navigation">
          {sections.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `account-link${isActive ? ' active' : ''}`}>
              <Icon size={16} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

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
      </aside>

      <section className="account-panel">
        <Outlet />
      </section>
    </main>
  )
}
