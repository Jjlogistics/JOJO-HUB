import { Link, useLocation } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'

export default function RequireAuth({ children }) {
  const {
    isAuthenticated,
    loading,
    customerProfileLoading,
    customerProfileError,
    refreshCustomerProfile,
  } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="auth-gate-page">
        <div className="auth-loading-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>Loading…</span>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    const redirect = encodeURIComponent(location.pathname + location.search)

    return (
      <div className="auth-gate-page">
        <section
          className="auth-required-card"
          aria-labelledby="auth-required-heading"
        >
          <div className="auth-required-icon" aria-hidden="true">
            <Lock size={28} />
          </div>
          <h1 id="auth-required-heading">Sign in required</h1>
          <p>Please sign in to view this page.</p>
          <Link
            to={`/login?redirect=${redirect}`}
            className="btn btn-primary"
          >
            Sign In
          </Link>
        </section>
      </div>
    )
  }

  if (customerProfileLoading) {
    return (
      <div className="auth-gate-page">
        <div className="auth-loading-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>Checking your account profile…</span>
        </div>
      </div>
    )
  }

  if (customerProfileError) {
    return (
      <div className="auth-gate-page">
        <section className="auth-required-card" role="alert">
          <h1>Account profile unavailable</h1>
          <p>{customerProfileError.message}</p>
          {customerProfileError.code !== 'CUSTOMER_IDENTITY_CONFLICT' && (
            <button type="button" className="btn btn-primary" onClick={refreshCustomerProfile}>
              Retry
            </button>
          )}
        </section>
      </div>
    )
  }

  return children
}