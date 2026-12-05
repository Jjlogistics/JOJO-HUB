import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Loader2, CheckCircle2, AlertCircle, ChevronLeft } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { handleAliExpressCallback } from '../../services/adminService'

const callbackUri = () => import.meta.env.VITE_ALIEXPRESS_REDIRECT_URI ||
  new URL('/admin/aliexpress/callback', import.meta.env.VITE_SITE_URL || window.location.origin).toString()

export default function AliExpressCallback() {
  const { t } = useTranslation()
  const { isAdminAuthenticated, adminLoading, hasAdminPermission } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [errorCode, setErrorCode] = useState('')
  const [expiresAt, setExpiresAt] = useState(null)
  const [refreshExpiresAt, setRefreshExpiresAt] = useState(null)
  const hasSubmitted = useRef(false)

  const canWriteSuppliers = hasAdminPermission('suppliers:write')

  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const hasValidParams = code && state

  useEffect(() => {
    if (!hasValidParams || hasSubmitted.current) {
      return
    }
    hasSubmitted.current = true

    ;(async () => {
      setStatus('loading')
      setError('')
      setErrorCode('')
      try {
        const response = await handleAliExpressCallback({
          code,
          state,
          redirectUri: callbackUri(),
        })
        const data = response?.data
        if (data?.success) {
          setStatus('success')
          if (data.expiresAt) setExpiresAt(new Date(data.expiresAt).toLocaleString())
          if (data.refreshExpiresAt) setRefreshExpiresAt(new Date(data.refreshExpiresAt).toLocaleString())
        } else {
          setStatus('error')
          setError(t('supplier.callback.error.generic'))
          setErrorCode('UNKNOWN')
        }
      } catch (cause) {
        if (!hasSubmitted.current) return
        const errCode = typeof cause?.code === 'string' ? cause.code : ''
        const errStatus = typeof cause?.status === 'number' ? cause.status : 0
        if (errCode === 'INVALID_STATE' || errStatus === 400) {
          setError(t('supplier.callback.error.invalidState'))
          setErrorCode(errCode || 'INVALID_STATE')
        } else if (errCode === 'ALIEXPRESS_NOT_CONFIGURED' || errStatus === 500 || errStatus === 503) {
          setError(t('supplier.callback.error.notConfigured'))
          setErrorCode(errCode || 'ALIEXPRESS_NOT_CONFIGURED')
        } else if (errCode === 'TOKEN_EXCHANGE_FAILED' || errStatus === 502) {
          setError(t('supplier.callback.error.tokenExchange'))
          setErrorCode(errCode || 'TOKEN_EXCHANGE_FAILED')
        } else if (errStatus === 401) {
          setError(t('supplier.callback.error.unauthorized'))
          setErrorCode('UNAUTHORIZED')
        } else if (errStatus === 403) {
          setError(t('supplier.callback.error.forbidden'))
          setErrorCode('FORBIDDEN')
        } else {
          setError(t('supplier.callback.error.generic'))
          setErrorCode(errCode || 'UNKNOWN')
        }
        setStatus('error')
      }
    })()
  }, [code, state, hasValidParams, navigate, t])

  if (adminLoading) {
    return (
      <div className="admin-page">
        <SEO title={t('supplier.callback.title')} robots="noindex,nofollow" />
        <div className="admin-callback-shell">
          <Loader2 size={32} aria-hidden="true" />
          <p>{t('common.checking')}</p>
        </div>
      </div>
    )
  }

  if (!isAdminAuthenticated) {
    navigate('/admin/login', { replace: true })
    return null
  }

  if (!canWriteSuppliers) {
    return (
      <div className="admin-page">
        <SEO title={t('supplier.callback.title')} robots="noindex,nofollow" />
        <div className="admin-callback-shell admin-state-card" role="alert" aria-labelledby="forbidden-title">
          <AlertCircle size={48} aria-hidden="true" />
          <h1 id="forbidden-title">{t('supplier.callback.error.permission')}</h1>
          <p>{t('supplier.callback.error.permissionDesc')}</p>
          <p className="admin-callback-error-code">{t('supplier.callback.errorCode', { code: 'FORBIDDEN' })}</p>
          <button className="btn btn-secondary" type="button" onClick={handleBackToSuppliers}>
            <ChevronLeft size={16} aria-hidden="true" /> {t('common.backToList')}
          </button>
        </div>
      </div>
    )
  }

  if (!hasValidParams) {
    let missingError = t('supplier.callback.error.missingBoth')
    let missingCode = 'MISSING_PARAMETERS'
    if (code && !state) {
      missingError = t('supplier.callback.error.missingState')
      missingCode = 'MISSING_STATE'
    } else if (!code && state) {
      missingError = t('supplier.callback.error.missingCode')
      missingCode = 'MISSING_CODE'
    }
    return (
      <div className="admin-page">
        <SEO title={t('supplier.callback.title')} robots="noindex,nofollow" />
        <div className="admin-callback-shell">
          <div className="admin-callback-card">
            <header className="admin-callback-header">
              <h1>{t('supplier.callback.title')}</h1>
              <p className="admin-callback-subtitle">{t('supplier.callback.subtitle')}</p>
            </header>
            <div className="admin-callback-state admin-callback-error" role="alert" aria-labelledby="error-title">
              <AlertCircle size={48} aria-hidden="true" className="admin-callback-icon-error" />
              <h2 id="error-title">{t('supplier.callback.failed')}</h2>
              <p className="admin-callback-error-message">{missingError}</p>
              <p className="admin-callback-error-code">{t('supplier.callback.errorCode', { code: missingCode })}</p>
              <div className="admin-callback-actions">
                <button className="btn btn-secondary" type="button" onClick={handleBackToSuppliers}>
                  <ChevronLeft size={16} aria-hidden="true" /> {t('common.backToList')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  function handleBackToSuppliers() {
    navigate('/admin/suppliers', { replace: true })
  }

  return (
    <div className="admin-page">
      <SEO title={t('supplier.callback.title')} robots="noindex,nofollow" />
      <div className="admin-callback-shell">
        <div className="admin-callback-card">
          <header className="admin-callback-header">
            <h1>{t('supplier.callback.title')}</h1>
            <p className="admin-callback-subtitle">{t('supplier.callback.subtitle')}</p>
          </header>

          {status === 'loading' && (
            <div className="admin-callback-state" role="status" aria-live="polite">
              <Loader2 size={48} aria-hidden="true" />
              <p>{t('supplier.callback.loading')}</p>
            </div>
          )}

          {status === 'success' && (
            <div className="admin-callback-state admin-callback-success" role="status" aria-live="polite">
              <CheckCircle2 size={48} aria-hidden="true" className="admin-callback-icon-success" />
              <h2>{t('supplier.callback.success')}</h2>
              <p>{t('supplier.callback.successDesc')}</p>
              <dl className="admin-callback-details">
                <div>
                  <dt>{t('supplier.callback.accessTokenExpires')}</dt>
                  <dd>{expiresAt || t('common.notProvided')}</dd>
                </div>
                <div>
                  <dt>{t('supplier.callback.refreshTokenExpires')}</dt>
                  <dd>{refreshExpiresAt || t('common.notProvided')}</dd>
                </div>
              </dl>
              <button className="btn btn-primary" type="button" onClick={handleBackToSuppliers}>
                <ChevronLeft size={16} aria-hidden="true" /> {t('supplier.callback.goToSuppliers')}
              </button>
            </div>
          )}

          {status === 'error' && (
            <div className="admin-callback-state admin-callback-error" role="alert" aria-labelledby="error-title">
              <AlertCircle size={48} aria-hidden="true" className="admin-callback-icon-error" />
              <h2 id="error-title">{t('supplier.callback.failed')}</h2>
              <p className="admin-callback-error-message">{error}</p>
              {errorCode && <p className="admin-callback-error-code">{t('supplier.callback.errorCode', { code: errorCode })}</p>}
              <div className="admin-callback-actions">
                <button className="btn btn-secondary" type="button" onClick={handleBackToSuppliers}>
                  <ChevronLeft size={16} aria-hidden="true" /> {t('common.backToList')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}