import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  AlertTriangle,
  UserPlus,
} from 'lucide-react'
import SEO from '../components/seo/SEO'
import PasswordInput from '../components/auth/PasswordInput'
import PasswordStrengthIndicator from '../components/auth/PasswordStrengthIndicator'
import CountrySelect from '../components/common/CountrySelect'
import { useAuth } from '../hooks/useAuth'
import {
  getDialingCode,
  toInternationalPhone,
  validatePhoneForCountry,
} from '../utils/phoneValidation'
import { getSafeRedirect } from '../utils/redirect'
import { getAuthErrorMessage } from '../utils/authErrors'
import {
  evaluatePassword,
  getPasswordErrors,
} from '../utils/passwordValidation'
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
    isAuthenticated,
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
  const [verificationSent, setVerificationSent] = useState(false)
  const fieldRefs = useRef({})

  const passwordEvaluation = useMemo(
    () => evaluatePassword(values.password),
    [values.password],
  )

  const dialingCode = getDialingCode(values.country)

  useEffect(() => {
    if (isAuthenticated && !verificationSent) {
      navigate(redirect, { replace: true })
    }
  }, [isAuthenticated, verificationSent, navigate, redirect])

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

    try {
      await signUp(values.email.trim(), values.password, {
        name: `${values.firstName.trim()} ${values.lastName.trim()}`,
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        country: values.country,
        phone: toInternationalPhone(values.phone, values.country),
      })
      setVerificationSent(true)
    } catch (error) {
      setFormError(error?.code === 'REQUEST_TIMEOUT'
        ? getAuthErrorMessage({ code: 'REGISTRATION_TIMEOUT' })
        : getAuthErrorMessage(error))
      setIsSubmitting(false)
      return
    }

    setIsSubmitting(false)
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
    <div className="auth-page">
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

        {verificationSent ? (
          <section
            className="auth-verification-panel"
            aria-labelledby="signup-verification-heading"
          >
            <h2 id="signup-verification-heading">
              <CheckCircle2 size={18} aria-hidden="true" />
              Check your email
            </h2>
            <p>
              We sent a verification link to <strong>{values.email.trim()}</strong>.
              Verify your email before signing in. The link expires in 24 hours.
            </p>
            <div className="auth-verification-actions">
              <Link
                className="btn btn-primary"
                to={`/login?redirect=${encodeURIComponent(redirect)}`}
              >
                Continue to sign in
              </Link>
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

            <p className="auth-switch">
              Already have an account?{' '}
              <Link to={`/login?redirect=${encodeURIComponent(redirect)}`}>
                Sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  )
}