import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, RotateCcw, AlertCircle, Package, ChevronRight } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { getPageMetadata } from '../config/site'
import {
  listCustomerRefunds,
  REFUND_STATUSES,
} from '../services/refundApi'
import { getApiErrorMessage } from '../utils/apiErrors'

const STATUS_LABELS = Object.fromEntries(REFUND_STATUSES.map((s) => [s.value, s.label]))

function statusClass(status) {
  return `support-badge support-badge-${status}`
}

export default function RefundHistory() {
  const { t } = useTranslation()
  const { user, isAuthenticated } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refunds, setRefunds] = useState([])
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 })
  const [requestedPage, setRequestedPage] = useState(1)
  const cancelled = useRef(false)

  const metadata = getPageMetadata('refundHistory')

  const loadRefunds = useCallback(async () => {
    if (!isAuthenticated || !user?.uid) {
      setRefunds([])
      setLoading(false)
      return
    }
    setError('')
    try {
      setLoading(true)
      const response = await listCustomerRefunds({ page: requestedPage, limit: pagination.limit })
      if (!cancelled.current) {
        setRefunds(Array.isArray(response?.data) ? response.data : [])
        if (response?.pagination) {
          setPagination((prev) => ({
            ...prev,
            page: response.pagination.page ?? prev.page,
            total: response.pagination.total ?? prev.total,
            totalPages: response.pagination.totalPages ?? prev.totalPages,
          }))
        }
      }
    } catch (err) {
      if (!cancelled.current) {
        setError(getApiErrorMessage(err))
      }
    } finally {
      if (!cancelled.current) setLoading(false)
    }
  }, [isAuthenticated, user?.uid, requestedPage, pagination.limit])

  useEffect(() => {
    cancelled.current = false
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadRefunds()
    return () => { cancelled.current = true }
  }, [loadRefunds])

  const refresh = useCallback(() => { loadRefunds() }, [loadRefunds])

  if (!isAuthenticated) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || t('refund.historyTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('refund.historyTitle')}</h1>
        </div>
        <section className="account-empty-panel" aria-labelledby="refund-signin-heading">
          <span className="account-missing-icon" aria-hidden="true">
            <RotateCcw size={28} />
          </span>
          <h2 id="refund-signin-heading" className="account-status-title">{t('refund.signInRequired')}</h2>
          <p className="account-status-description">
            {t('refund.signInDescription')}
          </p>
          <Link to="/login" className="btn btn-primary">
            {t('common.signIn')}
          </Link>
        </section>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || t('refund.historyTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('refund.historyTitle')}</h1>
        </div>
        <div className="account-status-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>{t('refund.loadingHistory')}</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || t('refund.historyTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('refund.historyTitle')}</h1>
        </div>
        <section className="account-status-panel" aria-labelledby="refund-error-heading" role="alert">
          <h2 id="refund-error-heading" className="account-status-title">
            <AlertCircle size={18} aria-hidden="true" />
            {t('refund.unableToLoad')}
          </h2>
          <p>{error}</p>
          <div className="account-status-actions">
            <button type="button" className="btn btn-primary" onClick={loadRefunds}>
              <RefreshCw size={16} aria-hidden="true" />
              {t('common.tryAgain')}
            </button>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="account-page">
      <SEO title={metadata?.title || t('refund.historyTitle')} />
      <div className="account-page-header">
        <div>
          <h1 className="account-page-title">{t('refund.historyTitle')}</h1>
          <p className="account-page-description">
            {t('refund.historyDescription')}
          </p>
        </div>
        <div className="account-page-actions">
          <button className="btn btn-secondary" type="button" onClick={refresh} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> {t('common.refresh')}
          </button>
          <Link to="/account/refunds/request" className="btn btn-primary">
            <RotateCcw size={16} aria-hidden="true" /> {t('refund.newRequest')}
          </Link>
        </div>
      </div>

      {refunds.length === 0 ? (
        <section className="account-empty-panel" aria-labelledby="no-refunds-heading">
          <span className="account-missing-icon" aria-hidden="true">
            <Package size={28} />
          </span>
          <h2 id="no-refunds-heading" className="account-status-title">{t('refund.noRequestsTitle')}</h2>
          <p className="account-status-description">
            {t('refund.noRequestsDescription')}
          </p>
          <Link to="/account/refunds/request" className="btn btn-primary">
            <RotateCcw size={16} aria-hidden="true" />
            {t('refund.newRequest')}
          </Link>
        </section>
      ) : (
        <>
          <ul className="refund-list" role="list" aria-label={t('refund.requestHistory')}>
            {refunds.map((refund) => (
              <li key={refund.id} className="refund-card">
                <article className="refund-card-main">
                  <header className="refund-card-header">
                    <div className="refund-card-meta">
                      <div className="refund-card-number">
                        <span className="refund-card-label">{t('refund.requestLabel')}</span>
                        <strong>{refund.id?.slice(-8).toUpperCase() || '—'}</strong>
                      </div>
                      <time dateTime={refund.createdAt}>
                        {refund.createdAt ? new Date(refund.createdAt).toLocaleDateString() : '—'}
                      </time>
                    </div>
                    <div className="refund-card-status-group">
                      <span className={statusClass(refund.status)}>
                        {STATUS_LABELS[refund.status] || refund.status}
                      </span>
                    </div>
                  </header>

                  <div className="refund-card-summary">
                    <div className="refund-card-order">
                      <span className="refund-card-label">{t('refund.orderLabel')}</span>
                      <Link to={`/account/orders/${refund.orderId}`} className="refund-order-link">
                        {refund.orderNumber || refund.orderId?.slice(-8).toUpperCase() || '—'}
                      </Link>
                    </div>
                    <div className="refund-card-reason">
                      <span className="refund-card-label">{t('refund.reason')}</span>
                      <span>{refund.reason || '—'}</span>
                    </div>
                    {refund.amountKobo && (
                      <div className="refund-card-amount">
                        <span className="refund-card-label">{t('refund.amount')}</span>
                        <span>{(refund.amountKobo / 100).toFixed(2)} {refund.currency || 'NGN'}</span>
                      </div>
                    )}
                  </div>
                </article>
                <footer className="refund-card-actions">
                  <Link
                    to={`/account/refunds/${refund.id}`}
                    className="btn btn-secondary btn-sm refund-view-btn"
                  >
                    {t('refund.viewDetails')}
                    <ChevronRight size={14} aria-hidden="true" />
                  </Link>
                </footer>
              </li>
            ))}
          </ul>

          {pagination.totalPages > 1 && (
            <div className="account-pagination">
              <button
                className="btn btn-outline btn-sm"
                type="button"
                disabled={pagination.page <= 1 || loading}
                onClick={() => setRequestedPage((p) => Math.max(1, p - 1))}
              >
                {t('common.previous')}
              </button>
              <span>{t('common.page', { current: pagination.page, total: pagination.totalPages })}</span>
              <button
                className="btn btn-outline btn-sm"
                type="button"
                disabled={pagination.page >= pagination.totalPages || loading}
                onClick={() => setRequestedPage((p) => p + 1)}
              >
                {t('common.next')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}