import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { RotateCcw, AlertCircle, ChevronLeft, Clock, FileText, MessageSquare, UserCheck, XCircle, CheckCircle, AlertTriangle } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import {
  getCustomerRefund,
  REFUND_STATUSES,
  REFUND_REASONS,
} from '../services/refundApi'
import { getApiErrorMessage } from '../utils/apiErrors'

const STATUS_LABELS = Object.fromEntries(REFUND_STATUSES.map((s) => [s.value, s.label]))
const REASON_LABELS = Object.fromEntries(REFUND_REASONS.map((r) => [r.value, r.label]))

function statusClass(status) {
  return `support-badge support-badge-${status}`
}

function statusIcon(status) {
  switch (status) {
    case 'approved':
      return <CheckCircle size={16} aria-hidden="true" />
    case 'rejected':
      return <XCircle size={16} aria-hidden="true" />
    case 'completed':
      return <UserCheck size={16} aria-hidden="true" />
    case 'under_review':
    case 'additional_info_required':
      return <AlertTriangle size={16} aria-hidden="true" />
    default:
      return <Clock size={16} aria-hidden="true" />
  }
}

export default function RefundDetail() {
  const { t } = useTranslation()
  const { user, isAuthenticated } = useAuth()
  const { id: refundId } = useParams()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refund, setRefund] = useState(null)
  const cancelled = useRef(false)

  const loadRefund = useCallback(async () => {
    if (!isAuthenticated || !user?.uid || !refundId) {
      setLoading(false)
      return
    }
    setError('')
    try {
      setLoading(true)
      const response = await getCustomerRefund(refundId)
      if (!cancelled.current) {
        setRefund(response?.data || response)
      }
    } catch (err) {
      if (!cancelled.current) {
        setError(getApiErrorMessage(err))
      }
    } finally {
      if (!cancelled.current) setLoading(false)
    }
  }, [isAuthenticated, user?.uid, refundId])

  useEffect(() => {
    cancelled.current = false
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadRefund()
    return () => { cancelled.current = true }
  }, [loadRefund])

  if (!isAuthenticated) {
    return (
      <div className="account-page">
        <SEO title={t('refund.detailTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('refund.detailTitle')}</h1>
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
        <SEO title={t('refund.detailTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('refund.detailTitle')}</h1>
        </div>
        <div className="account-status-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>{t('refund.loadingDetail')}</span>
        </div>
      </div>
    )
  }

  if (error || !refund) {
    return (
      <div className="account-page">
        <SEO title={t('refund.detailTitle')} />
        <div className="account-page-header">
          <div>
            <h1 className="account-page-title">{t('refund.detailTitle')}</h1>
          </div>
          <div className="account-page-actions">
            <Link to="/account/refunds" className="btn btn-secondary">
              <ChevronLeft size={16} aria-hidden="true" />
              {t('common.backToList')}
            </Link>
          </div>
        </div>
        <section className="account-status-panel" aria-labelledby="refund-error-heading" role="alert">
          <h2 id="refund-error-heading" className="account-status-title">
            <AlertCircle size={18} aria-hidden="true" />
            {t('refund.notFound')}
          </h2>
          <p>{error || t('refund.notFoundDescription')}</p>
          <div className="account-status-actions">
            <Link to="/account/refunds" className="btn btn-primary">
              <ChevronLeft size={16} aria-hidden="true" />
              {t('common.backToList')}
            </Link>
          </div>
        </section>
      </div>
    )
  }

  const isTerminal = ['approved', 'rejected', 'completed'].includes(refund.status)

  return (
    <div className="account-page">
      <SEO title={`${refund.id?.slice(-8).toUpperCase()} | ${t('refund.detailTitle')}`} />
      <div className="account-page-header">
        <div>
          <h1 className="account-page-title">{t('refund.detailTitle')}</h1>
        </div>
        <div className="account-page-actions">
          <Link to="/account/refunds" className="btn btn-secondary">
            <ChevronLeft size={16} aria-hidden="true" />
            {t('common.backToList')}
          </Link>
        </div>
      </div>

      <section className="account-panel refund-detail-panel" aria-labelledby="refund-detail-heading">
        <div className="account-panel-header">
          <h2 id="refund-detail-heading" className="account-panel-title">
            {t('refund.request')} <span className="refund-id-badge">#{refund.id?.slice(-8).toUpperCase()}</span>
          </h2>
        </div>

        <div className="refund-detail-header">
          <div className="refund-status-group">
            <span className={statusClass(refund.status)}>
              {statusIcon(refund.status)}
              {STATUS_LABELS[refund.status] || refund.status}
            </span>
            {refund.decisionAt && (
              <time className="refund-decision-date" dateTime={refund.decisionAt}>
                {t('refund.decidedOn')} {new Date(refund.decisionAt).toLocaleDateString()}
              </time>
            )}
          </div>
        </div>

        <dl className="refund-detail-grid">
          <div className="refund-detail-item">
            <dt>{t('refund.orderLabel')}</dt>
            <dd>
              <Link to={`/account/orders/${refund.orderId}`} className="refund-order-link">
                {refund.orderNumber || refund.orderId?.slice(-8).toUpperCase() || '—'}
              </Link>
            </dd>
          </div>
          <div className="refund-detail-item">
            <dt>{t('refund.reason')}</dt>
            <dd>{REASON_LABELS[refund.reason] || refund.reason || '—'}</dd>
          </div>
          <div className="refund-detail-item">
            <dt>{t('refund.submittedOn')}</dt>
            <dd><time dateTime={refund.createdAt}>{refund.createdAt ? new Date(refund.createdAt).toLocaleDateString() : '—'}</time></dd>
          </div>
          {refund.amountKobo && (
            <div className="refund-detail-item">
              <dt>{t('refund.amount')}</dt>
              <dd>{(refund.amountKobo / 100).toFixed(2)} {refund.currency || 'NGN'}</dd>
            </div>
          )}
          {refund.adminNotes && (
            <div className="refund-detail-item refund-detail-item-full">
              <dt>{t('refund.adminNotes')}</dt>
              <dd className="refund-admin-notes">{refund.adminNotes}</dd>
            </div>
          )}
        </dl>

        <div className="refund-detail-section">
          <h3 className="refund-section-title">
            <FileText size={18} aria-hidden="true" />
            {t('refund.customerExplanation')}
          </h3>
          <div className="refund-explanation-content">
            {refund.explanation}
          </div>
        </div>

        {refund.history && refund.history.length > 0 && (
          <div className="refund-detail-section">
            <h3 className="refund-section-title">
              <MessageSquare size={18} aria-hidden="true" />
              {t('refund.statusHistory')}
            </h3>
            <ul className="refund-history-list" role="list">
              {refund.history.map((entry, index) => (
                <li key={index} className="refund-history-item">
                  <div className="refund-history-status">
                    <span className={statusClass(entry.status)}>
                      {STATUS_LABELS[entry.status] || entry.status}
                    </span>
                  </div>
                  <div className="refund-history-meta">
                    <time dateTime={entry.at}>{entry.at ? new Date(entry.at).toLocaleString() : '—'}</time>
                    {entry.by && <span className="refund-history-by">{t('refund.by')} {entry.by === user.uid ? t('refund.you') : entry.by}</span>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {isTerminal && (
          <div className="refund-detail-section refund-resolution">
            <h3 className="refund-section-title">
              {refund.status === 'approved' ? (
                <>
                  <CheckCircle size={18} aria-hidden="true" />
                  {t('refund.approved')}
                </>
              ) : refund.status === 'rejected' ? (
                <>
                  <XCircle size={18} aria-hidden="true" />
                  {t('refund.rejected')}
                </>
              ) : (
                <>
                  <UserCheck size={18} aria-hidden="true" />
                  {t('refund.completed')}
                </>
              )}
            </h3>
            <p className="refund-resolution-text">
              {refund.status === 'approved' && t('refund.approvedDescription')}
              {refund.status === 'rejected' && t('refund.rejectedDescription')}
              {refund.status === 'completed' && t('refund.completedDescription')}
            </p>
          </div>
        )}

        {!isTerminal && refund.status !== 'additional_info_required' && (
          <p className="refund-pending-notice">
            {t('refund.underReviewNotice')}
          </p>
        )}

        {refund.status === 'additional_info_required' && (
          <div className="refund-additional-info-notice">
            <AlertCircle size={20} aria-hidden="true" />
            <div>
              <h4>{t('refund.additionalInfoRequired')}</h4>
              <p>{t('refund.additionalInfoDescription')}</p>
              <p>{t('refund.additionalInfoContact')}</p>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}