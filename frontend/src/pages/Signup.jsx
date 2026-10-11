import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  MailWarning,
  RotateCw,
  UserPlus,
} from 'lucide-react'
import SEO from '../components/seo/SEO'
import PasswordInput from '../components/auth/PasswordInput'
import PasswordStrengthIndicator from '../components/auth/PasswordStrengthIndicator'
import GoogleIcon from '../components/auth/GoogleIcon'
import CountrySelect from '../components/common/CountrySelect'
import { useAuth } from '../hooks/useAuth'
import {
  getDialingCode,
  toInternationalPhone,
  validatePhoneForCountry,
} from '../utils/phoneValidation'
import { getSafeRedirect } from '../utils/redirect'
import { getAuthErrorMessage } from '../utils/authErrors'
import { getFirestoreErrorMessage } from '../utils/firestoreErrors'
import {
  evaluatePassword,
  getPasswordErrors,
} from '../utils/passwordValidation'
import { createProfile } from '../services/profileService'
import { getPageMetadata } from '../config/site'

const INITIAL_VALUES = {
  firstName: '',
  lastName: '',
  country: '',
  phone: '',
  email: '',
  password: '',
  confirmPassword: '',
}

export default function Signup() {
  const {
    signUp,
    signInWithGoogle,
    sendEmailVerification,
    refreshAuthUser,
    signOut,
    isAuthenticated,
    user,
  } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const redirect = getSafeRedirect(searchParams.get('redirect'), '/account')

  const [values, setValues] = useState(INITIAL_VALUES)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false)
  const [accountCreated, setAccountCreated] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [isRetryingProfile, setIsRetryingProfile] = useState(false)
  const [resendState, setResendState] = useState('idle')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const fieldRefs = useRef({})

  const passwordEvaluation = useMemo(
    () => evaluatePassword(values.password),
    [values.password],
  )

  const dialingCode = getDialingCode(values.country)

  useEffect(() => {
    if (isAuthenticated && !accountCreated) {
      navigate(redirect, { replace: true })
    }
  }, [isAuthenticated, accountCreated, navigate, redirect])

  function updateField(field, value) {
    setValues((prev) => ({ ...prev, [field]: value }))
    setErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  function handleCountryChange(countryCode) {
    setValues((prev) => ({ ...prev, country: countryCode }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next.country
      // Revalidate the number against the newly selected
      // country; keep the entered digits untouched.
      if (values.phone.trim()) {
        const phoneError = validatePhoneForCountry(values.phone, countryCode)
        if (phoneError) {
          next.phone = phoneError
        } else {
          delete next.phone
        }
      }
      return next
    })
  }

  function validate() {
    const nextErrors = {}

    if (!values.firstName.trim()) {
      nextErrors.firstName = 'First name is required.'
    }
    if (!values.lastName.trim()) {
      nextErrors.lastName = 'Last name is required.'
    }
    if (!values.country) {
      nextErrors.country = 'Please select your country.'
    }

    const phoneError = validatePhoneForCountry(values.phone, values.country)
    if (phoneError) {
      nextErrors.phone = phoneError
    }

    const email = values.email.trim()
    if (!email) {
      nextErrors.email = 'Email address is required.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      nextErrors.email = 'Enter a valid email address.'
    }

    if (!values.password) {
      nextErrors.password = 'Password is required.'
    } else {
      const failedRequirements = getPasswordErrors(values.password)
      if (failedRequirements.length > 0) {
        nextErrors.password = `Password must ${failedRequirements.join(', ')}.`
      }
    }

    if (!values.confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your password.'
    } else if (values.confirmPassword !== values.password) {
      nextErrors.confirmPassword = 'Passwords do not match.'
    }

    if (!acceptedTerms) {
      nextErrors.terms = 'Please accept the Terms & Conditions to continue.'
    }

    return nextErrors
  }

  function focusFirstField() {
    const firstErrorField = Object.keys(errors)[0]
    if (firstErrorField === 'terms') {
      const field = document.getElementById('signup-terms')
      if (field) {
        field.focus()
      }
      return
    }
    if (firstErrorField) {
      const field = fieldRefs.current[firstErrorField]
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
    setProfileError('')

    try {
      const credential = await signUp(values.email.trim(), values.password)

      // The authentication account now exists. From this point
      // forward always show the verification panel — even if the
      // verification email or profile creation fails — so the
      // customer is never left wondering whether the account
      // was created, and retrying never creates a second account.
      setAccountCreated(true)

      try {
        await sendEmailVerification()
        setResendState('sent')
      } catch (verificationError) {
        // The account exists; only the verification email
        // failed. Keep the resend button enabled.
        setResendState('error')
        setFormError(getAuthErrorMessage(verificationError))
      }

      // The authentication account now exists. Attempt to create the
      // matching Firestore profile. If this fails, the account is still
      // valid and verified — surface a recoverable error instead of
      // pretending everything succeeded, and never re-run signUp here.
      try {
        await createProfile(credential.user.uid, {
          firstName: values.firstName,
          lastName: values.lastName,
          email: values.email.trim(),
          country: values.country,
          phone: toInternationalPhone(values.phone, values.country),
        })
        setProfileSaved(true)
      } catch (profileError) {
        setProfileError(getFirestoreErrorMessage(profileError))
      }
    } catch (error) {
      setFormError(getAuthErrorMessage(error))
      setIsSubmitting(false)
      return
    }

    setIsSubmitting(false)
  }

  async function handleRetryProfileCreation() {
    if (!user) return
    setIsRetryingProfile(true)
    setProfileError('')

    try {
      await createProfile(user.uid, {
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email.trim(),
        country: values.country,
        phone: toInternationalPhone(values.phone, values.country),
      })
      setProfileSaved(true)
    } catch (profileError) {
      setProfileError(getFirestoreErrorMessage(profileError))
    } finally {
      setIsRetryingProfile(false)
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

  async function handleSignOut() {
    setIsSigningOut(true)

    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch (error) {
      setFormError(getAuthErrorMessage(error))
    } finally {
      setIsSigningOut(false)
    }
  }

  const metadata = getPageMetadata('signup')

  const textFields = [
    {
      name: 'firstName',
      label: 'First Name',
      autoComplete: 'given-name',
      type: 'text',
    },
    {
      name: 'lastName',
      label: 'Last Name',
      autoComplete: 'family-name',
      type: 'text',
    },
  ]

  return (
    <main className="auth-page">
      <SEO
        title={metadata.title}
        description={metadata.description}
        canonical={metadata.canonical}
        robots={metadata.robots}
      />
      <div className="auth-card auth-card-wide">
        <header className="auth-card-header">
          <span className="auth-eyebrow">
            <UserPlus size={16} aria-hidden="true" />
            Create your account
          </span>
          <h1 className="auth-title">Create account</h1>
          <p className="auth-subtitle">
            Join JOJO HUB to save your details and track your orders.
          </p>
        </header>

        {accountCreated ? (
          <section
            className="auth-verification-panel"
            aria-labelledby="signup-verification-heading"
          >
            <h2 id="signup-verification-heading">
              <MailWarning size={18} aria-hidden="true" />
              Verify your email address
            </h2>
            <p>
              Your account has been created. Please verify
              your email address before continuing — we sent
              a verification message to{' '}
              <strong>{values.email.trim()}</strong>. Click
              the link in the email to confirm your address.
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
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleSignOut}
                disabled={isSigningOut}
              >
                {isSigningOut ? 'Signing out…' : 'Sign out'}
              </button>
            </div>

            {profileSaved && (
              <p className="auth-status" role="status">
                <CheckCircle2 size={16} aria-hidden="true" />
                Your profile details were saved to your account.
              </p>
            )}

            {profileError && (
              <div className="auth-profile-warning" role="alert">
                <p className="auth-profile-warning-title">
                  <AlertTriangle size={16} aria-hidden="true" />
                  Account created, but profile details were not saved yet.
                </p>
                <p>{profileError}</p>
                <p>Your sign-in account and verification email are unaffected.</p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleRetryProfileCreation}
                  disabled={isRetryingProfile}
                >
                  {isRetryingProfile ? 'Retrying…' : 'Retry saving profile'}
                </button>
              </div>
            )}

            {formError && (
              <p className="auth-alert" role="alert">
                <AlertTriangle size={16} aria-hidden="true" />
                {formError}
              </p>
            )}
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

            <div className="auth-form-grid">
              {textFields.map((field) => (
                <div
                  key={field.name}
                  className="field-group auth-form-field"
                >
                  <label
                    htmlFor={`signup-${field.name}`}
                    className="form-label"
                  >
                    {field.label}
                    <span className="product-required" aria-hidden="true">
                      {' '}
                      *
                    </span>
                  </label>
                  <input
                    id={`signup-${field.name}`}
                    type={field.type}
                    className="input"
                    value={values[field.name]}
                    onChange={(event) =>
                      updateField(field.name, event.target.value)
                    }
                    autoComplete={field.autoComplete}
                    aria-invalid={errors[field.name] ? 'true' : 'false'}
                    aria-describedby={
                      errors[field.name]
                        ? `signup-${field.name}-error`
                        : undefined
                    }
                    ref={(element) => {
                      fieldRefs.current[field.name] = element
                    }}
                  />
                  {errors[field.name] && (
                    <p
                      className="form-error"
                      id={`signup-${field.name}-error`}
                      role="alert"
                    >
                      {errors[field.name]}
                    </p>
                  )}
                </div>
              ))}

              <div className="field-group auth-form-field">
                <CountrySelect
                  id="signup-country"
                  label="Country"
                  value={values.country}
                  onChange={handleCountryChange}
                  error={errors.country}
                  fieldRef={(element) => {
                    fieldRefs.current.country = element
                  }}
                />
              </div>

              <div className="field-group auth-form-field">
                <label htmlFor="signup-phone" className="form-label">
                  Phone Number
                  <span className="product-required" aria-hidden="true">
                    {' '}
                    *
                  </span>
                </label>
                <span className="phone-input-wrapper">
                  {dialingCode && (
                    <span className="phone-input-prefix" aria-hidden="true">
                      {dialingCode}
                    </span>
                  )}
                  <input
                    id="signup-phone"
                    type="tel"
                    className="input"
                    value={values.phone}
                    onChange={(event) =>
                      updateField('phone', event.target.value)
                    }
                    autoComplete="tel"
                    inputMode="tel"
                    aria-invalid={errors.phone ? 'true' : 'false'}
                    aria-describedby={
                      [
                        errors.phone ? 'signup-phone-error' : null,
                        'signup-phone-hint',
                      ]
                        .filter(Boolean)
                        .join(' ')
                    }
                    ref={(element) => {
                      fieldRefs.current.phone = element
                    }}
                  />
                </span>
                <p className="form-helper" id="signup-phone-hint">
                  Enter your national number. The dialing code is added
                  automatically from your country.
                </p>
                {errors.phone && (
                  <p className="form-error" id="signup-phone-error" role="alert">
                    {errors.phone}
                  </p>
                )}
              </div>

              <div className="field-group auth-form-field">
                <label htmlFor="signup-email" className="form-label">
                  Email Address
                  <span className="product-required" aria-hidden="true">
                    {' '}
                    *
                  </span>
                </label>
                <input
                  id="signup-email"
                  type="email"
                  className="input"
                  value={values.email}
                  onChange={(event) => updateField('email', event.target.value)}
                  autoComplete="email"
                  aria-invalid={errors.email ? 'true' : 'false'}
                  aria-describedby={
                    errors.email ? 'signup-email-error' : undefined
                  }
                  ref={(element) => {
                    fieldRefs.current.email = element
                  }}
                />
                {errors.email && (
                  <p className="form-error" id="signup-email-error" role="alert">
                    {errors.email}
                  </p>
                )}
              </div>

              <div className="auth-form-field auth-form-field-full">
                <PasswordInput
                  id="signup-password"
                  label="Password"
                  value={values.password}
                  onChange={(value) => updateField('password', value)}
                  autoComplete="new-password"
                  error={errors.password}
                  hint="At least 8 characters with uppercase, lowercase, a number, and a special character."
                  inputRef={(element) => {
                    fieldRefs.current.password = element
                  }}
                />
                <PasswordStrengthIndicator
                  password={values.password}
                  evaluation={passwordEvaluation}
                />
              </div>

              <div className="auth-form-field auth-form-field-full">
                <PasswordInput
                  id="signup-confirm-password"
                  label="Confirm Password"
                  value={values.confirmPassword}
                  onChange={(value) =>
                    updateField('confirmPassword', value)
                  }
                  autoComplete="new-password"
                  error={errors.confirmPassword}
                  inputRef={(element) => {
                    fieldRefs.current.confirmPassword = element
                  }}
                />
              </div>
            </div>

            <div className="field-group auth-terms-group">
              <label className="auth-terms-label" htmlFor="signup-terms">
                <input
                  id="signup-terms"
                  type="checkbox"
                  className="checkbox"
                  checked={acceptedTerms}
                  onChange={(event) =>
                    setAcceptedTerms(event.target.checked)
                  }
                  aria-invalid={errors.terms ? 'true' : 'false'}
                  aria-describedby={
                    errors.terms ? 'signup-terms-error' : undefined
                  }
                />
                <span>
                  I accept the{' '}
                  <Link to="/terms">Terms &amp; Conditions</Link>
                </span>
              </label>
              {errors.terms && (
                <p className="form-error" id="signup-terms-error" role="alert">
                  {errors.terms}
                </p>
              )}
            </div>

            <button
              type="submit"
              className={`btn btn-primary auth-submit${isSubmitting ? ' btn-loading' : ''}`}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Creating account…' : 'Create Account'}
            </button>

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
              Already have an account?{' '}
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