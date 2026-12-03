import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { RefreshCw, AlertCircle, Package, ChevronLeft, Clock, MessageSquare, Send, CheckCircle2, XCircle, ShieldAlert } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { getPageMetadata } from '../config/site'
import {
  getCustomerDispute,
  addDisputeMessage,
  DISPUTE_STATUSES,
  DISPUTE_CATEGORIES,
} from '../services/disputeApi'
import { getApiErrorMessage } from '../utils/apiErrors'

const STATUS_LABELS = Object.fromEntries(DISPUTE_STATUSES.map((s) => [s.value, s.label]))
const CATEGORY_LABELS = Object.fromEntries(DISPUTE_CATEGORIES.map((c) => [c.value, c.label]))

function statusClass(status) {
  return `support-badge support-badge-${status}`
}

function statusIcon(status) {
  switch (status) {
    case 'resolved':
      return <CheckCircle2 size={16} aria-hidden="true" />
    case 'closed':
      return <XCircle size={16} aria-hidden="true" />
    case 'under_investigation':
    case 'awaiting_customer':
      return <ShieldAlert size={16} aria-hidden="true" />
    default:
      return <Clock size={16} aria-hidden="true" />
  }
}

export default function DisputeDetail() {
  const { t } = useTranslation()
  const { user, isAuthenticated } = useAuth()
  const { id: disputeId } = useParams()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [dispute, setDispute] = useState(null)
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [sentNotice, setSentNotice] = useState('')
  const cancelled = useRef(false)

  const metadata = getPageMetadata('disputeDetail')

  const loadDispute = useCallback(async () => {
    if (!isAuthenticated || !user?.uid || !disputeId) {
      setLoading(false)
      return
    }
    setError('')
    try {
      setLoading(true)
      const response = await getCustomerDispute(disputeId)
      if (!cancelled.current) {
        setDispute(response?.data || response)
      }
    } catch (err) {
      if (!cancelled.current) {
        setError(getApiErrorMessage(err))
      }
    } finally {
      if (!cancelled.current) setLoading(false)
    }
  }, [isAuthenticated, user?.uid, disputeId])

  useEffect(() => {
    cancelled.current = false
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadDispute()
    return () => { cancelled.current = true }
  }, [loadDispute])

  async function handleSend(event) {
    event.preventDefault()
    const text = message.trim()
    if (!text) return
    setSending(true)
    setSendError('')
    setSentNotice('')
    try {
      const response = await addDisputeMessage(disputeId, text)
      if (!cancelled.current) {
        setDispute(response?.data || response)
        setMessage('')
        setSentNotice(t('dispute.messageSent'))
      }
    } catch (err) {
      if (!cancelled.current) {
        setSendError(getApiErrorMessage(err, t))
      }
    } finally {
      if (!cancelled.current) setSending(false)
    }
  }

  if (!isAuthenticated) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || t('dispute.detailTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('dispute.detailTitle')}</h1>
        </div>
        <section className="account-empty-panel" aria-labelledby="dispute-signin-heading">
          <span className="account-missing-icon" aria-hidden="true"><Package size={28} /></span>
          <h2 id="dispute-signin-heading" className="account-status-title">{t('dispute.signInRequired')}</h2>
          <p className="account-status-description">{t('dispute.signInDescription')}</p>
          <Link to="/login" className="btn btn-primary">{t('common.signIn')}</Link>
        </section>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || t('dispute.detailTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('dispute.detailTitle')}</h1>
        </div>
        <div className="account-status-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>{t('dispute.loadingDetail')}</span>
        </div>
      </div>
    )
  }

  if (error || !dispute) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || t('dispute.detailTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('dispute.detailTitle')}</h1>
        </div>
        <section className="account-status-panel" aria-labelledby="dispute-error-heading" role="alert">
          <h2 id="dispute-error-heading" className="account-status-title">
            <AlertCircle size={18} aria-hidden="true" />
            {t('dispute.notFound')}
          </h2>
          <p>{error || t('dispute.notFoundDescription')}</p>
          <div className="account-status-actions">
            <Link to="/account/disputes" className="btn btn-primary">
              <ChevronLeft size={16} aria-hidden="true" />
              {t('common.backToList')}
            </Link>
          </div>
        </section>
      </div>
    )
  }

  const messages = Array.isArray(dispute.messages) ? dispute.messages : []

  return (
    <div className="account-page">
      <SEO title={`${dispute.id?.slice(-8).toUpperCase()} | ${t('dispute.detailTitle')}`} />
      <div className="account-page-header">
        <div>
          <h1 className="account-page-title">{t('dispute.detailTitle')}</h1>
        </div>
        <div className="account-page-actions">
          <Link to="/account/disputes" className="btn btn-secondary">
            <ChevronLeft size={16} aria-hidden="true" />
            {t('common.backToList')}
          </Link>
        </div>
      </div>

      <section className="account-panel refund-detail-panel" aria-labelledby="dispute-detail-heading">
        <div className="account-panel-header">
          <h2 id="dispute-detail-heading" className="account-panel-title">
            {t('dispute.request')} <span className="refund-id-badge">#{dispute.id?.slice(-8).toUpperCase()}</span>
          </h2>
        </div>

        <div className="refund-detail-header">
          <div className="refund-status-group">
            <span className={statusClass(dispute.status)}>
              {statusIcon(dispute.status)}
              {STATUS_LABELS[dispute.status] || dispute.status}
            </span>
            {dispute.resolvedAt && (
              <time className="refund-decision-date" dateTime={dispute.resolvedAt}>
                {t('dispute.resolvedOn')} {new Date(dispute.resolvedAt).toLocaleDateString()}
              </time>
            )}
          </div>
        </div>

        <dl className="refund-detail-grid">
          <div className="refund-detail-item">
            <dt>{t('dispute.orderLabel')}</dt>
            <dd>
              <Link to={`/account/orders/${dispute.orderId}`} className="refund-order-link">
                {dispute.orderNumber || dispute.orderId?.slice(-8).toUpperCase() || '—'}
              </Link>
            </dd>
          </div>
          <div className="refund-detail-item">
            <dt>{t('dispute.category')}</dt>
            <dd>{CATEGORY_LABELS[dispute.category] || dispute.category || '—'}</dd>
          </div>
          <div className="refund-detail-item">
            <dt>{t('dispute.submittedOn')}</dt>
            <dd><time dateTime={dispute.createdAt}>{dispute.createdAt ? new Date(dispute.createdAt).toLocaleDateString() : '—'}</time></dd>
          </div>
          {dispute.resolution && (
            <div className="refund-detail-item refund-detail-item-full">
              <dt>{t('dispute.resolution')}</dt>
              <dd className="refund-admin-notes">{dispute.resolution}</dd>
            </div>
          )}
        </dl>

        {dispute.evidence && (
          <div className="refund-detail-section">
            <h3 className="refund-section-title">
              <MessageSquare size={18} aria-hidden="true" />
              {t('dispute.evidence')}
            </h3>
            <div className="refund-explanation-content">{dispute.evidence}</div>
          </div>
        )}

        <div className="refund-detail-section">
          <h3 className="refund-section-title">
            <MessageSquare size={18} aria-hidden="true" />
            {t('dispute.conversation')}
          </h3>
          {messages.length === 0 ? (
            <p className="refund-pending-notice">{t('dispute.noMessages')}</p>
          ) : (
            <ul className="dispute-message-list" role="list">
              {messages.map((entry, index) => {
                const fromCustomer = entry.from === 'customer'
                return (
                  <li key={index} className={`dispute-message${fromCustomer ? ' is-customer' : ' is-admin'}`}>
                    <div className="dispute-message-meta">
                      <span className="dispute-message-author">
                        {fromCustomer ? t('dispute.customer') : t('dispute.admin')}
                      </span>
                      <time dateTime={entry.at}>{entry.at ? new Date(entry.at).toLocaleString() : '—'}</time>
                    </div>
                    <p className="dispute-message-text">{entry.text}</p>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {sentNotice && (
          <p className="account-form-success" role="status">
            <CheckCircle2 size={16} aria-hidden="true" />
            {sentNotice}
          </p>
        )}
        {sendError && (
          <p className="account-form-error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            {sendError}
          </p>
        )}

        <form className="dispute-message-form" onSubmit={handleSend}>
          <label htmlFor="dispute-message" className="dispute-select-label">{t('dispute.conversation')}</label>
          <textarea
            id="dispute-message"
            className="dispute-form-input"
            rows="3"
            maxLength="5000"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={t('dispute.messagePlaceholder')}
          />
          <div className="refund-form-actions">
            <button type="submit" className="btn btn-primary" disabled={sending || !message.trim()}>
              {sending ? (
                <>
                  <RefreshCw size={16} aria-hidden="true" />
                  {t('dispute.sending')}
                </>
              ) : (
                <>
                  <Send size={16} aria-hidden="true" />
                  {t('dispute.sendMessage')}
                </>
              )}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}