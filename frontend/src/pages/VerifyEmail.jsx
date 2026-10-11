import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  MailCheck,
  MailWarning,
  RotateCw,
} from 'lucide-react'
import SEO from '../components/seo/SEO'
import { useAuth } from '../hooks/useAuth'
import * as authService from '../services/authService'
import { getAuthErrorMessage } from '../utils/authErrors'
import { getPageMetadata } from '../config/site'

export default function VerifyEmail() {
  const {
    user,
    isAuthenticated,
    loading,
    refreshAuthUser,
    sendEmailVerification,
  } = useAuth()
  const [searchParams] = useSearchParams()

  const [verificationResult, setVerificationResult] = useState(null)
  const [verifiedEmail, setVerifiedEmail] = useState('')
  const [resultError, setResultError] = useState('')
  const [resendState, setResendState] = useState('idle')
  const [resendMessage, setResendMessage] = useState('')
  const [resendIsError, setResendIsError] = useState(false)

  // Firebase action codes are single-use. Process the link
  // exactly once, even if React StrictMode remounts effects.
  const hasProcessedRef = useRef(false)

  const mode = searchParams.get('mode')
  const oobCode = searchParams.get('oobCode')

  useEffect(() => {
    if (hasProcessedRef.current) return
    hasProcessedRef.current = true

    if (mode !== 'verifyEmail' || !oobCode) return

    async function verifyFromLink() {
      try {
        // Validate the code and learn which email it belongs
        // to before applying it. The code itself is never
        // logged, stored, or rendered.
        const info = await authService.checkEmailActionCode(oobCode)

        // Firebase confirms the verification only when
        // applyActionCode resolves successfully.
        await authService.applyEmailActionCode(oobCode)

        // Reload the signed-in session so emailVerified
        // updates across the app.
        if (isAuthenticated) {
          await refreshAuthUser()
        }

        setVerifiedEmail(info?.email || '')
        setVerificationResult('verified')
      } catch (error) {
        const errorCode = error?.code
        if (errorCode === 'auth/expired-action-code') {
          setVerificationResult('expired')
        } else if (errorCode === 'auth/invalid-action-code') {
          setVerificationResult('invalid')
        } else {
          setVerificationResult('error')
          setResultError(getAuthErrorMessage(error))
        }
      }
    }

    verifyFromLink()
  }, [mode, oobCode, isAuthenticated, refreshAuthUser, user])

  async function handleResend() {
    setResendState('sending')
    setResendMessage('')
    setResendIsError(false)

    try {
      await sendEmailVerification()
      setResendState('sent')
      setResendMessage('Verification email sent. Check your inbox.')
    } catch (error) {
      setResendState('error')
      setResendIsError(true)
      setResendMessage(getAuthErrorMessage(error))
    }
  }

  const metadata = getPageMetadata('verify-email')

  let displayStatus
  if (mode && mode !== 'verifyEmail') {
    displayStatus = 'unsupported'
  } else if (mode === 'verifyEmail' && oobCode) {
    displayStatus = verificationResult || 'checking'
  } else if (loading) {
    displayStatus = 'checking'
  } else if (isAuthenticated && user?.emailVerified) {
    displayStatus = 'verified'
  } else {
    displayStatus = 'pending'
  }

  const canResend = isAuthenticated && user && !user.emailVerified

  return (
    <main className="auth-page">
      <SEO
        title={metadata?.title || 'Verify Your Email'}
        description={metadata?.description || ''}
        canonical={metadata?.canonical || '/verify-email'}
        robots={metadata?.robots || 'noindex,nofollow'}
      />
      <div className="auth-card">
        <header className="auth-card-header">
          <span className="auth-eyebrow">
            <MailCheck size={16} aria-hidden="true" />
            Email verification
          </span>
          <h1 className="auth-title">Verify your email</h1>
          <p className="auth-subtitle">
            Confirm the email address for your JOJO HUB account.
          </p>
        </header>

        {displayStatus === 'checking' && (
          <div className="auth-loading-panel" role="status">
            <span className="auth-spinner" aria-hidden="true" />
            <span>Checking your verification link…</span>
          </div>
        )}

        {displayStatus === 'verified' && (
          <section
            className="auth-success-panel"
            aria-labelledby="verify-email-success-heading"
          >
            <h2 id="verify-email-success-heading">
              <CheckCircle2 size={18} aria-hidden="true" />
              Email verified
            </h2>
            <p>Your email has been verified successfully.</p>
            {verifiedEmail && (
              <p>
                Verified address: <strong>{verifiedEmail}</strong>
              </p>
            )}
            <div className="auth-verification-actions">
              <Link to="/account" className="btn btn-primary">
                Continue to your account
              </Link>
            </div>
          </section>
        )}

        {displayStatus === 'pending' && (
          <section
            className="auth-verification-panel"
            aria-labelledby="verify-email-pending-heading"
          >
            <h2 id="verify-email-pending-heading">
              <MailWarning size={18} aria-hidden="true" />
              Check your inbox
            </h2>
            <p>
              Please check your inbox and click the verification
              link.
              {user?.email && (
                <>
                  {' '}
                  We sent the message to{' '}
                  <strong>{user.email}</strong>.
                </>
              )}
            </p>
            {canResend ? (
              <div className="auth-verification-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleResend}
                  disabled={
                    resendState === 'sending' || resendState === 'sent'
                  }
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
              </div>
            ) : (
              <p className="auth-verification-signin">
                <Link
                  to={`/login?redirect=${encodeURIComponent('/verify-email')}`}
                >
                  Sign in
                </Link>{' '}
                to request a new verification email.
              </p>
            )}
            {resendMessage &&
              (resendIsError ? (
                <p className="auth-alert" role="alert">
                  <AlertTriangle size={16} aria-hidden="true" />
                  {resendMessage}
                </p>
              ) : (
                <p className="auth-status" role="status">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  {resendMessage}
                </p>
              ))}
          </section>
        )}

        {(displayStatus === 'expired' ||
          displayStatus === 'invalid') && (
          <section
            className="auth-verification-panel"
            aria-labelledby="verify-email-unavailable-heading"
          >
            <h2 id="verify-email-unavailable-heading">
              <MailWarning size={18} aria-hidden="true" />
              Link unavailable
            </h2>
            <p>
              This verification link may have expired, is invalid,
              or has already been used. Request a new verification
              email to verify your email address.
            </p>
            {canResend ? (
              <div className="auth-verification-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleResend}
                  disabled={
                    resendState === 'sending' || resendState === 'sent'
                  }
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
              </div>
            ) : (
              <p className="auth-verification-signin">
                <Link
                  to={`/login?redirect=${encodeURIComponent('/verify-email')}`}
                >
                  Sign in
                </Link>{' '}
                to request a new verification email.
              </p>
            )}
            {resendMessage &&
              (resendIsError ? (
                <p className="auth-alert" role="alert">
                  <AlertTriangle size={16} aria-hidden="true" />
                  {resendMessage}
                </p>
              ) : (
                <p className="auth-status" role="status">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  {resendMessage}
                </p>
              ))}
          </section>
        )}

        {displayStatus === 'error' && (
          <section
            className="auth-verification-panel"
            aria-labelledby="verify-email-error-heading"
          >
            <h2 id="verify-email-error-heading">
              <AlertTriangle size={18} aria-hidden="true" />
              Verification unavailable
            </h2>
            <p>
              {resultError ||
                'We could not verify your email right now. Please try again or request a new verification link.'}
            </p>
            {canResend && (
              <div className="auth-verification-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleResend}
                  disabled={
                    resendState === 'sending' || resendState === 'sent'
                  }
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
              </div>
            )}
          </section>
        )}

        {displayStatus === 'unsupported' && (
          <section
            className="auth-verification-panel"
            aria-labelledby="verify-email-unsupported-heading"
          >
            <h2 id="verify-email-unsupported-heading">
              <MailWarning size={18} aria-hidden="true" />
              Different sign-in action
            </h2>
            <p>
              This link is for a different sign-in action. If you
              asked to verify your email address, please use the
              link from your verification email.
            </p>
            <div className="auth-verification-actions">
              <Link to="/" className="btn btn-secondary">
                Go to JOJO HUB
              </Link>
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
