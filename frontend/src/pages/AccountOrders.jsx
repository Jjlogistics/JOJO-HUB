import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Package, AlertCircle, RefreshCw, ChevronRight } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { useAuth } from '../hooks/useAuth'
import { getCustomerOrders } from '../services/orderService'
import { getApiErrorMessage } from '../utils/apiErrors'
import { formatPrice } from '../utils/formatters'
import {
  formatOrderDate,
  getOrderDateTime,
  getOrderStatusClass,
  getOrderStatusLabel,
  getPaymentStatusClass,
  getPaymentStatusLabel,
} from '../utils/orderDisplay'
import { getPageMetadata } from '../config/site'
import { useTranslation } from 'react-i18next'
import i18n from '../i18n'

const DEFAULT_LIMIT = 20

export default function AccountOrders() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [lastOrderId, setLastOrderId] = useState(null)
  const [isLoadingMore, setIsLoadingMore] = useState(false)

  const metadata = getPageMetadata('orders')

  async function loadOrders(append = false) {
    if (!user?.uid) {
      setError(i18n.t('account.signInToViewOrders'))
      setLoading(false)
      return
    }

    try {
      if (!append) {
        setLoading(true)
      } else {
        setIsLoadingMore(true)
      }
      setError('')

      const data = append && lastOrderId ? { limit: DEFAULT_LIMIT, startAfter: lastOrderId } : { limit: DEFAULT_LIMIT }
      const result = await getCustomerOrders(data)

      if (append) {
        setOrders((prev) => [...prev, ...result])
      } else {
        setOrders(result)
      }

      if (result.length > 0) {
        setLastOrderId(result[result.length - 1].id)
        setHasMore(result.length === DEFAULT_LIMIT)
      } else {
        setHasMore(false)
      }
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setLoading(false)
      setIsLoadingMore(false)
    }
  }

  useEffect(() => {
    let cancelled = false

    async function loadInitialOrders() {
      if (!user?.uid) {
        if (!cancelled) {
          setError(i18n.t('account.signInToViewOrders'))
          setLoading(false)
        }
        return
      }

      try {
        setLoading(true)
        setError('')

        const result = await getCustomerOrders({ limit: DEFAULT_LIMIT })

        if (!cancelled) {
          setOrders(result)

          if (result.length > 0) {
            setLastOrderId(result[result.length - 1].id)
            setHasMore(result.length === DEFAULT_LIMIT)
          } else {
            setHasMore(false)
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(getApiErrorMessage(err))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadInitialOrders()

    return () => {
      cancelled = true
    }
  }, [user?.uid])

  function handleRetry() {
    loadOrders(false)
  }

  function handleLoadMore() {
    if (!isLoadingMore && hasMore) {
      loadOrders(true)
    }
  }

  return (
    <div className="account-page">
      <SEO
        title={metadata.title}
        description={metadata.description}
        canonical={metadata.canonical}
        robots={metadata.robots}
      />

      <header className="account-page-header">
        <h1 className="account-page-title">{t('account.orders')}</h1>
        <p className="account-page-description">
          {t('account.orderHistoryDescription')}
        </p>
      </header>

      {loading ? (
        <div className="account-status-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>{t('account.loadingOrders')}</span>
        </div>
      ) : error ? (
        <section className="account-status-panel" aria-labelledby="orders-error-heading" role="alert">
          <h2 id="orders-error-heading" className="account-status-title">
            <AlertCircle size={18} aria-hidden="true" />
            {t('account.unableOrders')}
          </h2>
          <p>{error}</p>
          <div className="account-status-actions">
            <button type="button" className="btn btn-primary" onClick={handleRetry}>
              <RefreshCw size={16} aria-hidden="true" />
              {t('common.tryAgain')}
            </button>
          </div>
        </section>
      ) : orders.length === 0 ? (
        <section className="account-empty-panel" aria-labelledby="orders-empty-heading">
          <div className="account-missing-icon" aria-hidden="true">
            <Package size={28} />
          </div>
          <h2 id="orders-empty-heading" className="account-status-title">
            {t('account.noOrdersTitle')}
          </h2>
          <p className="account-status-description">
            {t('account.noOrdersDescription')}
          </p>
          <Link to="/shop" className="btn btn-primary">
            <Package size={16} aria-hidden="true" />
            {t('account.startShopping')}
          </Link>
        </section>
      ) : (
        <>
          <ul className="order-list" role="list" aria-label={t('account.orderHistory')}>
            {orders.map((order) => (
              <li key={order.id} className="order-card">
                <article className="order-card-main">
                  <header className="order-card-header">
                    <div className="order-card-meta">
                      <div className="order-card-number">
                        <span className="order-card-label">{t('account.orderLabel')}</span>
                        <strong>{order.orderNumber}</strong>
                      </div>
                      <time className="order-card-date" dateTime={getOrderDateTime(order.createdAt)}>
                        {formatOrderDate(order.createdAt)}
                      </time>
                    </div>
                    <div className="order-card-status-group">
                      <span className={`order-status-badge ${getOrderStatusClass(order.status)}`}>
                        {getOrderStatusLabel(order.status)}
                      </span>
                      <span className={`order-payment-badge ${getPaymentStatusClass(order.paymentStatus)}`}>
                        {getPaymentStatusLabel(order.paymentStatus)}
                      </span>
                    </div>
                  </header>

                  <div className="order-card-summary">
                    <div className="order-card-items">
                      {order.items?.slice(0, 3).map((item, index) => (
                        <span key={`${item.productId || item.name}-${index}`} className="order-item-preview">
                          {item.name} × {item.quantity}
                        </span>
                      ))}
                      {order.items && order.items.length > 3 && (
                        <span className="order-item-preview order-more-count">
                          {t('account.moreItems', { count: order.items.length - 3 })}
                        </span>
                      )}
                    </div>
                    <div className="order-card-total">
                      {Number.isFinite(order.totalKobo) && order.currency
                        ? formatPrice(order.totalKobo / 100, order.currency)
                        : t('account.totalUnavailable')}
                    </div>
                  </div>
                </article>
                <footer className="order-card-actions">
                  <Link
                    to={`/account/orders/${order.id}`}
                    className="btn btn-secondary order-view-btn"
                  >
                    {t('account.viewDetails')}
                    <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                </footer>
              </li>
            ))}
          </ul>

          {hasMore && (
            <div className="order-load-more">
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleLoadMore}
                disabled={isLoadingMore}
              >
                {isLoadingMore ? (
                  <>
                    <span className="auth-spinner auth-spinner--small" aria-hidden="true" />
                    {t('common.loading')}
                  </>
                ) : (
                  t('account.loadMoreOrders')
                )}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}