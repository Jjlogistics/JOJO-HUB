import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, MailCheck } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { newAuthService } from '../services/newAuthService'
import { getAuthErrorMessage } from '../utils/authErrors'
import { getPageMetadata } from '../config/site'

export default function VerifyEmail() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const [status, setStatus] = useState('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const metadata = getPageMetadata('login')

  async function handleVerify() {
    setStatus('verifying')
    setErrorMessage('')
    try {
      await newAuthService.verifyEmail(token)
      setStatus('verified')
    } catch (error) {
      setErrorMessage(getAuthErrorMessage(error))
      setStatus('failed')
    }
  }

  return (
    <div className="auth-page">
      <SEO
        title="Verify your email | JOJO HUB"
        description={metadata.description}
        canonical={metadata.canonical}
        robots="noindex,nofollow"
      />
      <section className="auth-card" aria-labelledby="verify-email-title">
        <header className="auth-card-header">
          <span className="auth-eyebrow">
            <MailCheck size={16} aria-hidden="true" />
            Email verification
          </span>
          <h1 className="auth-title" id="verify-email-title">Verify your email</h1>
        </header>

        {!token && (
          <p className="auth-alert" role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            This verification link is missing its token. Request another email from the sign-in page.
          </p>
        )}

        {token && status === 'idle' && (
          <>
            <p className="auth-subtitle">
              Confirm your email address to activate your JOJO HUB account.
            </p>
            <button type="button" className="btn btn-primary auth-submit" onClick={handleVerify}>
              Verify email address
            </button>
          </>
        )}

        {status === 'verifying' && (
          <p className="auth-status" role="status">Verifying your email…</p>
        )}

        {status === 'verified' && (
          <>
            <p className="auth-status" role="status">
              <CheckCircle2 size={16} aria-hidden="true" />
              Your email is verified. You can now sign in.
            </p>
            <Link className="btn btn-primary auth-submit" to="/login">
              Continue to sign in
            </Link>
          </>
        )}

        {status === 'failed' && (
          <>
            <p className="auth-alert" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              {errorMessage}
            </p>
            <Link to="/login">Return to sign in to request another verification email.</Link>
          </>
        )}
      </section>
    </div>
  )
}
