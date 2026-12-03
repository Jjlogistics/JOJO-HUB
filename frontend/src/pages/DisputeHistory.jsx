import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, AlertCircle, Package, ChevronRight } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { getPageMetadata } from '../config/site'
import {
  listCustomerDisputes,
  DISPUTE_STATUSES,
} from '../services/disputeApi'
import { getApiErrorMessage } from '../utils/apiErrors'

const STATUS_LABELS = Object.fromEntries(DISPUTE_STATUSES.map((s) => [s.value, s.label]))

function statusClass(status) {
  return `support-badge support-badge-${status}`
}

export default function DisputeHistory() {
  const { t } = useTranslation()
  const { user, isAuthenticated } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [disputes, setDisputes] = useState([])
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 })
  const [requestedPage, setRequestedPage] = useState(1)
  const cancelled = useRef(false)

  const metadata = getPageMetadata('disputeHistory')

  const loadDisputes = useCallback(async () => {
    if (!isAuthenticated || !user?.uid) {
      setDisputes([])
      setLoading(false)
      return
    }
    setError('')
    try {
      setLoading(true)
      const response = await listCustomerDisputes({ page: requestedPage, limit: pagination.limit })
      if (!cancelled.current) {
        setDisputes(Array.isArray(response?.data) ? response.data : [])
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
    loadDisputes()
    return () => { cancelled.current = true }
  }, [loadDisputes])

  const refresh = useCallback(() => { loadDisputes() }, [loadDisputes])

  if (!isAuthenticated) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || t('dispute.historyTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('dispute.historyTitle')}</h1>
        </div>
        <section className="account-empty-panel" aria-labelledby="dispute-signin-heading">
          <span className="account-missing-icon" aria-hidden="true">
            <Package size={28} />
          </span>
          <h2 id="dispute-signin-heading" className="account-status-title">{t('dispute.signInRequired')}</h2>
          <p className="account-status-description">
            {t('dispute.signInDescription')}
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
        <SEO title={metadata?.title || t('dispute.historyTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('dispute.historyTitle')}</h1>
        </div>
        <div className="account-status-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>{t('dispute.loadingHistory')}</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || t('dispute.historyTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('dispute.historyTitle')}</h1>
        </div>
        <section className="account-status-panel" aria-labelledby="dispute-error-heading" role="alert">
          <h2 id="dispute-error-heading" className="account-status-title">
            <AlertCircle size={18} aria-hidden="true" />
            {t('dispute.unableToLoad')}
          </h2>
          <p>{error}</p>
          <div className="account-status-actions">
            <button type="button" className="btn btn-primary" onClick={loadDisputes}>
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
      <SEO title={metadata?.title || t('dispute.historyTitle')} />
      <div className="account-page-header">
        <div>
          <h1 className="account-page-title">{t('dispute.historyTitle')}</h1>
          <p className="account-page-description">
            {t('dispute.historyDescription')}
          </p>
        </div>
        <div className="account-page-actions">
          <button className="btn btn-secondary" type="button" onClick={refresh} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> {t('common.refresh')}
          </button>
          <Link to="/account/disputes/new" className="btn btn-primary">
            <Package size={16} aria-hidden="true" /> {t('dispute.newDispute')}
          </Link>
        </div>
      </div>

      {disputes.length === 0 ? (
        <section className="account-empty-panel" aria-labelledby="no-disputes-heading">
          <span className="account-missing-icon" aria-hidden="true">
            <Package size={28} />
          </span>
          <h2 id="no-disputes-heading" className="account-status-title">{t('dispute.noDisputesTitle')}</h2>
          <p className="account-status-description">
            {t('dispute.noDisputesDescription')}
          </p>
          <Link to="/account/disputes/new" className="btn btn-primary">
            <Package size={16} aria-hidden="true" />
            {t('dispute.newDispute')}
          </Link>
        </section>
      ) : (
        <>
          <ul className="dispute-list" role="list" aria-label={t('dispute.history')}>
            {disputes.map((dispute) => (
              <li key={dispute.id} className="dispute-card">
                <article className="dispute-card-main">
                  <header className="dispute-card-header">
                    <div className="dispute-card-meta">
                      <div className="dispute-card-number">
                        <span className="dispute-card-label">{t('dispute.disputeLabel')}</span>
                        <strong>{dispute.id?.slice(-8).toUpperCase() || '—'}</strong>
                      </div>
                      <time dateTime={dispute.createdAt}>
                        {dispute.createdAt ? new Date(dispute.createdAt).toLocaleDateString() : '—'}
                      </time>
                    </div>
                    <div className="dispute-card-status-group">
                      <span className={statusClass(dispute.status)}>
                        {STATUS_LABELS[dispute.status] || dispute.status}
                      </span>
                    </div>
                  </header>

                  <div className="dispute-card-summary">
                    <div className="dispute-card-order">
                      <span className="dispute-card-label">{t('dispute.orderLabel')}</span>
                      <Link to={`/account/orders/${dispute.orderId}`} className="dispute-order-link">
                        {dispute.orderNumber || dispute.orderId?.slice(-8).toUpperCase() || '—'}
                      </Link>
                    </div>
                    <div className="dispute-card-category">
                      <span className="dispute-card-label">{t('dispute.category')}</span>
                      <span>{dispute.category || '—'}</span>
                    </div>
                  </div>
                </article>
                <footer className="dispute-card-actions">
                  <Link
                    to={`/account/disputes/${dispute.id}`}
                    className="btn btn-secondary btn-sm dispute-view-btn"
                  >
                    {t('dispute.viewDetails')}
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