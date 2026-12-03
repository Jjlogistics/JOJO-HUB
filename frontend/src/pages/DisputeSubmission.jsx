import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, RefreshCw, Save, AlertCircle, CheckCircle2, Package } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { getPageMetadata } from '../config/site'
import {
  createDispute,
  DISPUTE_CATEGORIES,
} from '../services/disputeApi'
import { getCustomerOrders } from '../services/orderService'
import { getApiErrorMessage } from '../utils/apiErrors'

export default function DisputeSubmission() {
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
  const [selectedCategory, setSelectedCategory] = useState('')
  const [description, setDescription] = useState('')
  const [evidence, setEvidence] = useState('')
  const cancelled = useRef(false)

  const metadata = getPageMetadata('disputeSubmission')

  const loadOrders = useCallback(async (page = 1) => {
    if (!isAuthenticated || !user?.uid) {
      setOrders([])
      setLoading(false)
      return
    }
    setError('')
    try {
      setLoading(true)
      const response = await getCustomerOrders({ page, limit: pagination.limit })
      if (!cancelled.current) {
        setOrders(Array.isArray(response) ? response : [])
        setPagination((prev) => ({
          ...prev,
          page,
          total: response.length,
          totalPages: Math.ceil(response.length / prev.limit) || 1,
        }))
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
      await createDispute({
        orderId: selectedOrderId,
        category: selectedCategory,
        description,
        evidence: evidence.trim() || undefined,
      })
      setSubmitSuccess(t('dispute.submitted'))
      setSelectedOrderId('')
      setSelectedCategory('')
      setDescription('')
      setEvidence('')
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
        <SEO title={metadata?.title || t('dispute.submitTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('dispute.submitTitle')}</h1>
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
        <SEO title={metadata?.title || t('dispute.submitTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('dispute.submitTitle')}</h1>
        </div>
        <div className="account-status-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>{t('dispute.loadingOrders')}</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || t('dispute.submitTitle')} />
        <div className="account-page-header">
          <h1 className="account-page-title">{t('dispute.submitTitle')}</h1>
        </div>
        <section className="account-status-panel" aria-labelledby="dispute-error-heading" role="alert">
          <h2 id="dispute-error-heading" className="account-status-title">
            <AlertCircle size={18} aria-hidden="true" />
            {t('dispute.unableToLoad')}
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
      <SEO title={metadata?.title || t('dispute.submitTitle')} />
      <div className="account-page-header">
        <div>
          <h1 className="account-page-title">{t('dispute.submitTitle')}</h1>
          <p className="account-page-description">
            {t('dispute.submitDescription')}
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
          <h2 id="eligible-orders-heading" className="account-panel-title">{t('dispute.selectOrder')}</h2>
        </div>

        {orders.length === 0 ? (
          <section className="account-empty-panel" aria-labelledby="no-orders-heading">
            <span className="account-missing-icon" aria-hidden="true">
              <Package size={28} />
            </span>
            <h3 id="no-orders-heading" className="account-status-title">{t('dispute.noOrdersTitle')}</h3>
            <p className="account-status-description">
              {t('dispute.noOrdersDescription')}
            </p>
          </section>
        ) : (
          <>
            <div className="dispute-order-selector">
              <label htmlFor="dispute-order-select" className="dispute-select-label">
                {t('dispute.selectOrderLabel')}
              </label>
              <select
                id="dispute-order-select"
                className="dispute-form-input"
                value={selectedOrderId}
                onChange={(e) => setSelectedOrderId(e.target.value)}
                required
              >
                <option value="">{t('dispute.selectOrderPlaceholder')}</option>
                {orders.map((order) => (
                  <option key={order.id} value={order.id}>
                    {order.orderNumber} — {order.items?.map(i => `${i.name} × ${i.quantity}`).join(', ') || t('dispute.itemsUnavailable')}
                  </option>
                ))}
              </select>
            </div>

            <form className="dispute-form" onSubmit={handleSubmit}>
              <div className="dispute-form-grid">
                <div className="dispute-form-field">
                  <label htmlFor="dispute-category">{t('dispute.category')}</label>
                  <select
                    id="dispute-category"
                    name="category"
                    className="dispute-form-input"
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    required
                  >
                    <option value="">{t('dispute.selectCategory')}</option>
                    {DISPUTE_CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>{cat.label}</option>
                    ))}
                  </select>
                </div>
                <div className="dispute-form-field dispute-form-field-full">
                  <label htmlFor="dispute-description">{t('dispute.description')}</label>
                  <textarea
                    id="dispute-description"
                    name="description"
                    className="dispute-form-input"
                    rows="5"
                    required
                    maxLength="5000"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t('dispute.descriptionPlaceholder')}
                  />
                </div>
                <div className="dispute-form-field dispute-form-field-full">
                  <label htmlFor="dispute-evidence">{t('dispute.evidence')}</label>
                  <textarea
                    id="dispute-evidence"
                    name="evidence"
                    className="dispute-form-input"
                    rows="4"
                    maxLength="5000"
                    value={evidence}
                    onChange={(e) => setEvidence(e.target.value)}
                    placeholder={t('dispute.evidencePlaceholder')}
                  />
                </div>
              </div>
              <div className="dispute-form-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting || !selectedOrderId || !selectedCategory || !description.trim()}
                >
                  {submitting ? (
                    <>
                      <Save size={16} aria-hidden="true" />
                      {t('common.submitting')}
                    </>
                  ) : (
                    <>
                      <ArrowRight size={16} aria-hidden="true" />
                      {t('dispute.submitDispute')}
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

      <section className="account-panel" aria-labelledby="dispute-process-heading">
        <div className="account-panel-header">
          <h2 id="dispute-process-heading" className="account-panel-title">{t('dispute.processTitle')}</h2>
        </div>
        <div className="dispute-process-content">
          <p>{t('dispute.processDescription')}</p>
          <ul>
            <li>{t('dispute.processStep1')}</li>
            <li>{t('dispute.processStep2')}</li>
            <li>{t('dispute.processStep3')}</li>
            <li>{t('dispute.processStep4')}</li>
          </ul>
        </div>
      </section>
    </div>
  )
}