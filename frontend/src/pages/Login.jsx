import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Mail,
} from 'lucide-react'
import SEO from '../components/seo/SEO'
import PasswordInput from '../components/auth/PasswordInput'
import { useAuth } from '../hooks/useAuth'
import { getSafeRedirect } from '../utils/redirect'
import { getAuthErrorMessage } from '../utils/authErrors'
import { getPageMetadata } from '../config/site'

export default function Login() {
  const { signIn, resendVerification, isAuthenticated } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const redirect = getSafeRedirect(searchParams.get('redirect'), '/account')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [canResendVerification, setCanResendVerification] = useState(false)
  const [isResendingVerification, setIsResendingVerification] = useState(false)
  const firstErrorRef = useRef(null)

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirect, { replace: true })
    }
  }, [isAuthenticated, navigate, redirect])

  function validate() {
    const nextErrors = {}

    const emailValue = email.trim()
    if (!emailValue) {
      nextErrors.email = 'Email address is required.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailValue)) {
      nextErrors.email = 'Please enter a valid email address.'
    }

    if (!password) {
      nextErrors.password = 'Password is required.'
    }

    return nextErrors
  }

  function focusFirstField() {
    const firstErrorField = Object.keys(errors)[0]
    if (firstErrorField) {
      const field = document.getElementById(`login-${firstErrorField}`)
      if (field) {
        field.focus()
      }
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()

    const validationErrors = validate()
    setErrors(validationErrors)

    if (Object.keys(validationErrors).length > 0) {
      focusFirstField()
      return
    }

    setIsSubmitting(true)
    setFormError('')
    setStatusMessage('')
    setCanResendVerification(false)
    try {
      await signIn(email.trim(), password)
      navigate(redirect, { replace: true })
    } catch (error) {
      setFormError(getAuthErrorMessage(error))
      setCanResendVerification(error?.code === 'EMAIL_NOT_VERIFIED')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleResendVerification() {
    setIsResendingVerification(true)
    setFormError('')
    setStatusMessage('')
    try {
      await resendVerification(email.trim())
      setStatusMessage('If an unverified account exists, we will attempt to send a verification link. If it does not arrive, try again later or contact support.')
      setCanResendVerification(false)
    } catch (error) {
      setFormError(getAuthErrorMessage(error))
    } finally {
      setIsResendingVerification(false)
    }
  }

  const metadata = getPageMetadata('login')

  return (
    <div className="auth-page">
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
            Welcome back
          </span>
          <h1 className="auth-title">Sign in</h1>
          <p className="auth-subtitle">
            Access your account to continue your order.
          </p>
        </header>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {formError && (
              <p className="auth-alert" role="alert">
                <AlertTriangle size={16} aria-hidden="true" />
                {formError}
              </p>
            )}
            {canResendVerification && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleResendVerification}
                disabled={isResendingVerification}
              >
                {isResendingVerification ? 'Sending verification email…' : 'Resend verification email'}
              </button>
            )}
            {statusMessage && (
              <p className="auth-status" role="status">
                <CheckCircle2 size={16} aria-hidden="true" />
                {statusMessage}
              </p>
            )}

            <div className="field-group">
              <label htmlFor="login-email" className="form-label">
                Email Address
                <span className="product-required" aria-hidden="true"> *</span>
              </label>
              <span className="auth-input-affix">
                <Mail size={17} aria-hidden="true" />
                <input
                  id="login-email"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  inputMode="email"
                  aria-invalid={errors.email ? 'true' : 'false'}
                  aria-describedby={
                    errors.email ? 'login-email-error' : undefined
                  }
                />
              </span>
              {errors.email && (
                <p className="form-error" id="login-email-error" role="alert">
                  {errors.email}
                </p>
              )}
            </div>

            <PasswordInput
              id="login-password"
              label="Password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
              error={errors.password}
              inputRef={firstErrorRef}
            />

            <button
              type="submit"
              className={`btn btn-primary auth-submit${isSubmitting ? ' btn-loading' : ''}`}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Signing in…' : 'Sign In'}
            </button>

            <div className="auth-footer-links">
              <Link to={`/forgot-password?redirect=${encodeURIComponent(redirect)}`}>
                Forgot password?
              </Link>
            </div>

            <p className="auth-switch">
              Don't have an account?{' '}
              <Link
                to={`/signup?redirect=${encodeURIComponent(redirect)}`}
              >
                Create an account
              </Link>
            </p>
        </form>
      </div>
    </div>
  )
}