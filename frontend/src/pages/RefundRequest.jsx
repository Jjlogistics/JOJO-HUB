import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, RefreshCw, Save, RotateCcw, AlertCircle, CheckCircle2, Package } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { getPageMetadata } from '../config/site'
import {
  getEligibleOrders,
  createRefundRequest,
  REFUND_REASONS,
} from '../services/refundApi'
import { getApiErrorMessage } from '../utils/apiErrors'

export default function RefundRequest() {
  const { t } = useTranslation()
  const { user, isAuthenticated } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [orders, setOrders] = useState([])
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 })
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitSuccess, setSubmitSuccess] = useState('')
  const [selectedOrderId, setSelectedOrderId] = useState('')
  const [selectedReason, setSelectedReason] = useState('')
  const [explanation, setExplanation] = useState('')
  const [amountKobo, setAmountKobo] = useState('')
  const cancelled = useRef(false)

  const metadata = getPageMetadata('refundRequest')

  const loadOrders = useCallback(async (page = 1) => {
    if (!isAuthenticated || !user?.uid) {
      setOrders([])
      setLoading(false)
      return
    }
    setError('')
    try {
      setLoading(true)
      const response = await getEligibleOrders({ page, limit: pagination.limit })
      if (!cancelled.current) {
        setOrders(Array.isArray(response?.data) ? response.data : [])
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
  }, [isAuthenticated, user?.uid, pagination.limit])

  useEffect(() => {
    cancelled.current = false
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadOrders(1)
    return () => { cancelled.current = true }
  }, [loadOrders])

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setSubmitError('')
    setSubmitSuccess('')

    try {
      await createRefundRequest({
        orderId: selectedOrderId,
        reason: selectedReason,
        explanation,
        amountKobo: amountKobo ? parseInt(amountKobo, 10) : undefined,
      })
      setSubmitSuccess(t('refund.requestSubmitted'))
      setSelectedOrderId('')
      setSelectedReason('')
      setExplanation('')
      setAmountKobo('')
    } catch (err) {
      setSubmitError(getApiErrorMessage(err, t))
    } finally {
      setSubmitting(false)
    }
  }

  const handleRetry = () => loadOrders(pagination.page)

  if (!isAuthenticated) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || t('refund.requestTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('refund.requestTitle')}</h1>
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
            <ArrowRight size={16} aria-hidden="true" />
            {t('common.signIn')}
          </Link>
        </section>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || t('refund.requestTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('refund.requestTitle')}</h1>
        </div>
        <div className="account-status-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>{t('refund.loadingOrders')}</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || t('refund.requestTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('refund.requestTitle')}</h1>
        </div>
        <section className="account-status-panel" aria-labelledby="refund-error-heading" role="alert">
          <h2 id="refund-error-heading" className="account-status-title">
            <AlertCircle size={18} aria-hidden="true" />
            {t('refund.unableToLoad')}
          </h2>
          <p>{error}</p>
          <div className="account-status-actions">
            <button type="button" className="btn btn-primary" onClick={handleRetry}>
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
      <SEO title={metadata?.title || t('refund.requestTitle')} />
      <div className="account-page-header">
        <div>
          <h1 className="account-page-title">{t('refund.requestTitle')}</h1>
          <p className="account-page-description">
            {t('refund.requestDescription')}
          </p>
        </div>
      </div>

      {submitSuccess && (
        <p className="account-form-success" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          {submitSuccess}
        </p>
      )}
      {submitError && (
        <p className="account-form-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          {submitError}
        </p>
      )}

      <section className="account-panel" aria-labelledby="eligible-orders-heading">
        <div className="account-panel-header">
          <h2 id="eligible-orders-heading" className="account-panel-title">{t('refund.eligibleOrders')}</h2>
        </div>

        {orders.length === 0 ? (
          <section className="account-empty-panel" aria-labelledby="no-eligible-heading">
            <span className="account-missing-icon" aria-hidden="true">
              <Package size={28} />
            </span>
            <h3 id="no-eligible-heading" className="account-status-title">{t('refund.noEligibleOrders')}</h3>
            <p className="account-status-description">
              {t('refund.noEligibleDescription')}
            </p>
          </section>
        ) : (
          <>
            <div className="refund-order-selector">
              <label htmlFor="refund-order-select" className="refund-select-label">
                {t('refund.selectOrder')}
              </label>
              <select
                id="refund-order-select"
                className="refund-form-input"
                value={selectedOrderId}
                onChange={(e) => setSelectedOrderId(e.target.value)}
                required
              >
                <option value="">{t('refund.selectOrderPlaceholder')}</option>
                {orders.map((order) => (
                  <option key={order.id} value={order.id}>
                    {order.orderNumber} — {order.items?.map(i => `${i.name} × ${i.quantity}`).join(', ') || t('refund.itemsUnavailable')}
                  </option>
                ))}
              </select>
            </div>

            <form className="refund-form" onSubmit={handleSubmit}>
              <div className="refund-form-grid">
                <div className="refund-form-field">
                  <label htmlFor="refund-reason">{t('refund.reason')}</label>
                  <select
                    id="refund-reason"
                    name="reason"
                    className="refund-form-input"
                    value={selectedReason}
                    onChange={(e) => setSelectedReason(e.target.value)}
                    required
                  >
                    <option value="">{t('refund.selectReason')}</option>
                    {REFUND_REASONS.map((reason) => (
                      <option key={reason.value} value={reason.value}>{reason.label}</option>
                    ))}
                  </select>
                </div>
                <div className="refund-form-field">
                  <label htmlFor="refund-amount">{t('refund.amountOptional')}</label>
                  <input
                    id="refund-amount"
                    name="amountKobo"
                    type="number"
                    className="refund-form-input"
                    min="0"
                    step="1"
                    value={amountKobo}
                    onChange={(e) => setAmountKobo(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <div className="refund-form-field refund-form-field-full">
                  <label htmlFor="refund-explanation">{t('refund.explanation')}</label>
                  <textarea
                    id="refund-explanation"
                    name="explanation"
                    className="refund-form-input"
                    rows="5"
                    required
                    maxLength="5000"
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    placeholder={t('refund.explanationPlaceholder')}
                  />
                </div>
              </div>
              <div className="refund-form-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting || !selectedOrderId || !selectedReason || !explanation.trim()}
                >
                  {submitting ? (
                    <>
                      <Save size={16} aria-hidden="true" />
                      {t('common.submitting')}
                    </>
                  ) : (
                    <>
                      <RotateCcw size={16} aria-hidden="true" />
                      {t('refund.submitRequest')}
                    </>
                  )}
                </button>
              </div>
            </form>
          </>
        )}

        {pagination.totalPages > 1 && (
          <div className="account-pagination">
            <button
              className="btn btn-outline btn-sm"
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => loadOrders(Math.max(1, pagination.page - 1))}
            >
              {t('common.previous')}
            </button>
            <span>{t('common.page', { current: pagination.page, total: pagination.totalPages })}</span>
            <button
              className="btn btn-outline btn-sm"
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => loadOrders(pagination.page + 1)}
            >
              {t('common.next')}
            </button>
          </div>
        )}
      </section>

      <section className="account-panel" aria-labelledby="refund-policy-heading">
        <div className="account-panel-header">
          <h2 id="refund-policy-heading" className="account-panel-title">{t('refund.policyTitle')}</h2>
        </div>
        <div className="refund-policy-content">
          <p>{t('refund.policyDescription')}</p>
          <ul>
            <li>{t('refund.policyPoint1')}</li>
            <li>{t('refund.policyPoint2')}</li>
            <li>{t('refund.policyPoint3')}</li>
            <li>{t('refund.policyPoint4')}</li>
            <li>{t('refund.policyPoint5')}</li>
          </ul>
        </div>
      </section>
    </div>
  )
}