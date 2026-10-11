import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Mail,
  MailWarning,
  RotateCw,
} from 'lucide-react'
import SEO from '../components/seo/SEO'
import PasswordInput from '../components/auth/PasswordInput'
import GoogleIcon from '../components/auth/GoogleIcon'
import { useAuth } from '../hooks/useAuth'
import { getSafeRedirect } from '../utils/redirect'
import { getAuthErrorMessage } from '../utils/authErrors'
import { getPageMetadata } from '../config/site'

export default function Login() {
  const {
    signIn,
    signInWithGoogle,
    sendEmailVerification,
    refreshAuthUser,
    isAuthenticated,
  } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const redirect = getSafeRedirect(searchParams.get('redirect'), '/account')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false)
  const [requiresVerification, setRequiresVerification] = useState(false)
  const [resendState, setResendState] = useState('idle')
  const [isRefreshing, setIsRefreshing] = useState(false)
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
    setRequiresVerification(false)

    try {
      const userCredential = await signIn(email.trim(), password)
      const user = userCredential?.user

      const isProviderAccount = user?.providerData?.some(
        (provider) => provider.providerId !== 'password',
      )

      if (user && !user.emailVerified && !isProviderAccount) {
        setRequiresVerification(true)
        return
      }

      navigate(redirect, { replace: true })
    } catch (error) {
      setFormError(getAuthErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleGoogleSignIn() {
    setIsGoogleSubmitting(true)
    setFormError('')
    setStatusMessage('')

    try {
      await signInWithGoogle()
      navigate(redirect, { replace: true })
    } catch (error) {
      setFormError(getAuthErrorMessage(error))
    } finally {
      setIsGoogleSubmitting(false)
    }
  }

  async function handleResendVerification() {
    setResendState('sending')
    setFormError('')

    try {
      await sendEmailVerification()
      setResendState('sent')
      setStatusMessage('Verification email sent.')
    } catch (error) {
      setResendState('error')
      setFormError(getAuthErrorMessage(error))
    }
  }

  async function handleRefreshVerification() {
    setIsRefreshing(true)
    setFormError('')

    try {
      const currentUser = await refreshAuthUser()
      if (currentUser?.emailVerified) {
        navigate(redirect, { replace: true })
      } else {
        setStatusMessage(
          'Email not verified yet. Please check your inbox and click the verification link.',
        )
      }
    } catch (error) {
      setFormError(getAuthErrorMessage(error))
    } finally {
      setIsRefreshing(false)
    }
  }

  const metadata = getPageMetadata('login')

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
            Welcome back
          </span>
          <h1 className="auth-title">Sign in</h1>
          <p className="auth-subtitle">
            Access your account to continue your order.
          </p>
        </header>

        {requiresVerification ? (
          <section
            className="auth-verification-panel"
            aria-labelledby="login-verification-heading"
          >
            <h2 id="login-verification-heading">
              <MailWarning size={18} aria-hidden="true" />
              Verify your email address
            </h2>
            <p>
              Please verify your email address before continuing. Check your
              inbox for the verification message we sent to{' '}
              <strong>{email.trim()}</strong>.
            </p>
            <div className="auth-verification-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleResendVerification}
                disabled={resendState === 'sending' || resendState === 'sent'}
              >
                <RotateCw
                  size={15}
                  aria-hidden="true"
                  className={resendState === 'sending' ? 'spin' : ''}
                />
                {resendState === 'sending'
                  ? 'Sending…'
                  : resendState === 'sent'
                    ? 'Verification email sent'
                    : 'Resend verification email'}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleRefreshVerification}
                disabled={isRefreshing}
              >
                {isRefreshing ? 'Checking…' : 'Check verification status'}
              </button>
            </div>
          </section>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {formError && (
              <p className="auth-alert" role="alert">
                <AlertTriangle size={16} aria-hidden="true" />
                {formError}
              </p>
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

            <div className="auth-divider" aria-hidden="true">
              <span>or continue with</span>
            </div>

            <button
              type="button"
              className={`btn btn-google${isGoogleSubmitting ? ' btn-loading' : ''}`}
              onClick={handleGoogleSignIn}
              disabled={isSubmitting || isGoogleSubmitting}
            >
              <GoogleIcon />
              {isGoogleSubmitting ? 'Continuing with Google…' : 'Continue with Google'}
            </button>

            <p className="auth-switch">
              Don't have an account?{' '}
              <Link
                to={`/signup?redirect=${encodeURIComponent(redirect)}`}
              >
                Create an account
              </Link>
            </p>
          </form>
        )}
      </div>
    </main>
  )
}