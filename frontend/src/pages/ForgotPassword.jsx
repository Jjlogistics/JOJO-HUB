import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, KeyRound, Mail } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { useAuth } from '../hooks/useAuth'
import { getSafeRedirect } from '../utils/redirect'
import { getAuthErrorMessage } from '../utils/authErrors'
import { getPageMetadata } from '../config/site'

export default function ForgotPassword() {
  const { sendPasswordReset } = useAuth()
  const [searchParams] = useSearchParams()
  const redirect = getSafeRedirect(searchParams.get('redirect'), '/account')

  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const emailRef = useRef(null)

  function validate() {
    const emailValue = email.trim()
    if (!emailValue) {
      return 'Email address is required.'
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailValue)) {
      return 'Enter a valid email address.'
    }
    return ''
  }

  async function handleSubmit(event) {
    event.preventDefault()

    const validationError = validate()
    if (validationError) {
      setError(validationError)
      if (emailRef.current) {
        emailRef.current.focus()
      }
      return
    }

    setIsSubmitting(true)
    setError('')

    try {
      await sendPasswordReset(email.trim())
      setIsSubmitted(true)
    } catch (authError) {
      setError(getAuthErrorMessage(authError))
    } finally {
      setIsSubmitting(false)
    }
  }

  const metadata = getPageMetadata('forgot-password')

  return (
    <main className="auth-page">
      <SEO
        title={metadata.title}
        description={metadata.description}
        canonical={metadata.canonical}
        robots={metadata.robots}
      />
      <div className="auth-card">
        <header className="auth-card-header">
          <span className="auth-eyebrow">
            <KeyRound size={16} aria-hidden="true" />
            Account recovery
          </span>
          <h1 className="auth-title">Forgot password</h1>
          <p className="auth-subtitle">
            Reset your password with a link sent to your email.
          </p>
        </header>

        {isSubmitted ? (
          <section
            className="auth-success-panel"
            aria-labelledby="forgot-success-heading"
          >
            <h2 id="forgot-success-heading">
              <CheckCircle2 size={18} aria-hidden="true" />
              Check your email
            </h2>
            <p>
              If an account exists for{' '}
              <strong>{email.trim()}</strong>, we'll send password reset
              instructions to that address.
            </p>
            <Link to={`/login?redirect=${encodeURIComponent(redirect)}`} className="btn btn-primary">
              Back to Sign In
            </Link>
          </section>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {error && (
              <p className="auth-alert" role="alert">
                <AlertTriangle size={16} aria-hidden="true" />
                {error}
              </p>
            )}

            <div className="field-group">
              <label htmlFor="forgot-email" className="form-label">
                Email Address
                <span className="product-required" aria-hidden="true"> *</span>
              </label>
              <span className="auth-input-affix">
                <Mail size={17} aria-hidden="true" />
                <input
                  id="forgot-email"
                  ref={emailRef}
                  type="email"
                  className="input"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  inputMode="email"
                  aria-invalid={error ? 'true' : 'false'}
                  aria-describedby={error ? 'forgot-email-error' : undefined}
                />
              </span>
              {error && (
                <p className="form-error" id="forgot-email-error" role="alert">
                  {error}
                </p>
              )}
            </div>

            <button
              type="submit"
              className={`btn btn-primary auth-submit${isSubmitting ? ' btn-loading' : ''}`}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Sending…' : 'Send Reset Link'}
            </button>

            <p className="auth-switch">
              Remember your password?{' '}
              <Link to={`/login?redirect=${encodeURIComponent(redirect)}`}>
                Sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </main>
  )
}