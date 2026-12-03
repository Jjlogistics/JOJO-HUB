import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { LockKeyhole, ShieldAlert } from 'lucide-react'
import SEO from '../../components/seo/SEO'

export default function AdminLogin() {
  const { adminSignIn, adminLoading, adminError } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSignIn(event) {
    event.preventDefault()
    setSubmitting(true)
    try {
      await adminSignIn(email, password)
      navigate('/admin/dashboard', { replace: true })
    } catch {
      setSubmitting(false)
    }
  }

  return (
    <main className="admin-login-page">
      <SEO title="Administrator Sign-In | JOJO HUB" robots="noindex,nofollow" />
      <div className="admin-login-container">
        <div className="admin-login-card">
          <div className="admin-login-header">
            <LockKeyhole size={32} aria-hidden="true" />
            <h1>Administrator Sign-In</h1>
            <p>Sign in with your JOJO HUB administrator account.</p>
          </div>
          {adminError && <div className="admin-login-error" role="alert">
            <ShieldAlert size={16} aria-hidden="true" />
            <span>{adminError}</span>
          </div>}
          <form className="admin-login-form" onSubmit={handleSignIn}>
            <div className="admin-login-field">
              <label htmlFor="admin-email">Email address</label>
              <input
                id="admin-email"
                className="admin-login-input"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <label htmlFor="admin-password">Password</label>
              <input
                id="admin-password"
                className="admin-login-input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button className="admin-login-btn" type="submit" disabled={adminLoading || submitting}>
              {adminLoading || submitting ? 'Signing in…' : 'Sign in as administrator'}
            </button>
          </form>
          <div className="admin-login-footer">
            <p>Need an administrator account? Contact a SUPER_ADMIN to create one.</p>
          </div>
        </div>
      </div>
    </main>
  )
}
