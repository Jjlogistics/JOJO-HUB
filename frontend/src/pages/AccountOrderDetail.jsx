import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Package, MapPin, ArrowLeft } from 'lucide-react'
import SEO from '../components/seo/SEO'
import Breadcrumbs from '../components/seo/Breadcrumbs'
import { useAuth } from '../hooks/useAuth'
import { getCountryByCode } from '../data/countries'
import { getStandardDeliveryEstimate } from '../utils/deliveryEstimate'
import { getPageMetadata } from '../config/site'
import { getApiErrorMessage } from '../utils/apiErrors'
import { getCustomerOrderById } from '../services/orderService'
import { useTranslation } from 'react-i18next'
import { formatPrice } from '../utils/formatters'
import {
  formatOrderDate,
  getOrderDateTime,
  getOrderStatusClass,
  getOrderStatusLabel,
  getPaymentStatusClass,
  getPaymentStatusLabel,
} from '../utils/orderDisplay'

function getSafeTrackingUrl(value) {
  if (typeof value !== 'string') return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch {
    return ''
  }
}

export default function AccountOrderDetail() {
  const { t } = useTranslation()
  const { orderId } = useParams()
  const { user } = useAuth()
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const metadata = getPageMetadata('confirmation')

  useEffect(() => {
    let cancelled = false

    async function loadOrder() {
      if (!orderId || !user?.uid) {
        if (!cancelled) {
          setError(t('account.signInToViewOrder'))
          setLoading(false)
        }
        return
      }

      try {
        const found = await getCustomerOrderById(orderId)
        if (cancelled) return

        if (found) {
          setOrder(found)
        } else {
          setError(t('account.orderNotFoundDescription'))
        }
      } catch (err) {
        if (cancelled) return
        setError(getApiErrorMessage(err, t))
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadOrder()

    return () => {
      cancelled = true
    }
  }, [orderId, user?.uid, t])

  if (loading) {
    return (
      <div className="confirmation-page">
        <div className="container">
          <div className="confirmation-loading" role="status">
            <span className="auth-spinner" aria-hidden="true" />
            <span>{t('account.loadingOrderDetails')}</span>
          </div>
        </div>
      </div>
    )
  }

  if (error || !order) {
    return (
      <div className="confirmation-page">
        <div className="container">
          <SEO title={t('account.orderNotFound')} description="" canonical="/account/orders" robots="noindex,nofollow" />
          <div className="confirmation-error" role="alert">
            <div className="confirmation-error-icon" aria-hidden="true">
              <Package size={48} />
            </div>
            <h1>{t('account.orderNotFound')}</h1>
            <p>{error || t('account.noOrderInfo')}</p>
            <div className="confirmation-actions">
              <Link to="/account/orders" className="btn btn-primary">
                {t('account.backToOrders')}
              </Link>
              <Link to="/shop" className="btn btn-secondary">
                {t('checkout.returnToShop')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const deliveryAddress = order.deliveryAddress || {}
  const country = deliveryAddress.country
    ? getCountryByCode(deliveryAddress.country)
    : null
  const orderCurrency = order.currency
  const formatOrderAmount = (amountKobo) =>
    Number.isFinite(amountKobo) && orderCurrency
      ? formatPrice(amountKobo / 100, orderCurrency)
      : t('order.amountUnavailable')
  const itemCount = order.items?.length || 0
  const itemLabel = itemCount === 1 ? t('order.item') : t('order.items')
  const trackingNumber = order.trackingNumber || order.tracking?.number
  const trackingUrl = getSafeTrackingUrl(order.trackingUrl || order.tracking?.url)

  const breadcrumbItems = [
    { label: t('navigation.home'), path: '/' },
    { label: t('account.title'), path: '/account' },
    { label: t('account.orders'), path: '/account/orders' },
    { label: order.orderNumber, path: `/account/orders/${order.id}` },
  ]

  return (
    <div className="confirmation-page">
      <SEO
        title={`Order ${order.orderNumber} | ${metadata.title}`}
        description={metadata.description}
        canonical={metadata.canonical}
        robots={metadata.robots}
      />
      <div className="container">
        <nav className="confirmation-breadcrumbs" aria-label={t('common.breadcrumb')}>
          <Breadcrumbs items={breadcrumbItems} />
        </nav>

        <header className="confirmation-header">
          <div className="confirmation-header-top">
            <Link to="/account/orders" className="confirmation-back-link">
              <ArrowLeft size={20} aria-hidden="true" />
               <span>{t('account.backToOrders')}</span>
            </Link>
            <div className="confirmation-success-icon confirmation-order-icon" aria-hidden="true">
              <Package size={32} />
            </div>
          </div>
            <h1 className="confirmation-title">{t('order.orderDetails')}</h1>
          <p className="confirmation-subtitle">
            {t('account.orderNumber')} <strong>{order.orderNumber}</strong> {t('order.placedOn')} <time dateTime={getOrderDateTime(order.createdAt)}>
              {formatOrderDate(order.createdAt, { dateStyle: 'long', timeStyle: 'short' })}
            </time>.
          </p>
        </header>

        <div className="confirmation-grid">
          <section className="confirmation-main" aria-labelledby="confirmation-details-heading">
            <h2 id="confirmation-details-heading" className="confirmation-section-title">
              {t('order.orderDetails')}
            </h2>

            <dl className="confirmation-meta">
              <div className="confirmation-meta-item">
                <dt>{t('account.orderNumber')}</dt>
                <dd>{order.orderNumber}</dd>
              </div>
              <div className="confirmation-meta-item">
                <dt>{t('order.orderDate')}</dt>
                <dd>{formatOrderDate(order.createdAt, { dateStyle: 'long', timeStyle: 'short' })}</dd>
              </div>
              <div className="confirmation-meta-item">
                <dt>{t('account.orderStatus')}</dt>
                <dd>
                  <span className={`order-status-badge ${getOrderStatusClass(order.status)}`}>
                    {getOrderStatusLabel(order.status)}
                  </span>
                </dd>
              </div>
              <div className="confirmation-meta-item">
                <dt>{t('order.paymentStatus')}</dt>
                <dd>
                  <span className={`order-payment-badge ${getPaymentStatusClass(order.paymentStatus)}`}>
                    {getPaymentStatusLabel(order.paymentStatus)}
                  </span>
                </dd>
              </div>
              {order.fulfillmentStatus && (
                <div className="confirmation-meta-item">
                  <dt>{t('account.fulfillmentStatus')}</dt>
                  <dd>
                    <span className={`order-status-badge ${getOrderStatusClass(order.fulfillmentStatus)}`}>
                      {getOrderStatusLabel(order.fulfillmentStatus)}
                    </span>
                  </dd>
                </div>
              )}
              {trackingNumber && (
                <div className="confirmation-meta-item">
                  <dt>{t('order.trackingNumber')}</dt>
                  <dd>
                    {trackingUrl ? (
                      <a href={trackingUrl} target="_blank" rel="noreferrer">
                        {trackingNumber}
                      </a>
                    ) : trackingNumber}
                  </dd>
                </div>
              )}
              {!trackingNumber && trackingUrl && (
                <div className="confirmation-meta-item">
                  <dt>{t('order.tracking')}</dt>
                  <dd><a href={trackingUrl} target="_blank" rel="noreferrer">{t('order.viewTracking')}</a></dd>
                </div>
              )}
            </dl>

            <section className="confirmation-delivery" aria-labelledby="confirmation-delivery-heading">
              <h3 id="confirmation-delivery-heading" className="confirmation-subsection-title">
                <MapPin size={18} aria-hidden="true" />
                {t('checkout.deliveryAddress')}
              </h3>
              <address className="confirmation-address">
                <p>
                  {[deliveryAddress.firstName, deliveryAddress.lastName].filter(Boolean).join(' ')}
                </p>
                {deliveryAddress.street && <p>{deliveryAddress.street}</p>}
                {deliveryAddress.apartment && <p>{deliveryAddress.apartment}</p>}
                <p>
                  {[deliveryAddress.city, deliveryAddress.stateRegion, deliveryAddress.postalCode]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                {(country?.name || deliveryAddress.country) && (
                  <p>{country?.name || deliveryAddress.country}</p>
                )}
                {deliveryAddress.phone && <p>{deliveryAddress.phone}</p>}
                {deliveryAddress?.country && (
                  <p className="confirmation-note" role="status">
                    <strong>{t('checkout.standardDeliveryEstimateLabel', 'Estimated delivery (business days):')}</strong>{" "}
                    {getStandardDeliveryEstimate(deliveryAddress.country)}
                  </p>
                )}
              </address>
            </section>

            <section className="confirmation-items" aria-labelledby="confirmation-items-heading">
              <h3 id="confirmation-items-heading" className="confirmation-subsection-title">
                <Package size={18} aria-hidden="true" />
                {t('order.itemsOrdered')}
              </h3>
              <ul className="confirmation-items-list">
                {order.items?.map((item, index) => (
                  <li key={`${item.productId || item.name}-${index}`} className="confirmation-item">
                    <div className="confirmation-item-info">
                      <p className="confirmation-item-name">{item.name}</p>
                      {item.variants && Object.keys(item.variants).length > 0 && (
                        <ul className="confirmation-item-variants">
                          {Object.entries(item.variants).map(([variantId, variant]) => (
                            <li key={variantId}>{variant.name}: {variant.value}</li>
                          ))}
                        </ul>
                      )}
                      {item.personalization && Object.keys(item.personalization).length > 0 && (
                        <ul className="confirmation-item-personalization">
                          {Object.entries(item.personalization).map(([field, value]) => (
                            <li key={field}>{field}: {value}</li>
                          ))}
                        </ul>
                      )}
                      <p className="confirmation-item-qty-price">
                        {t('order.qty')}: {item.quantity} × {formatOrderAmount(item.unitPriceKobo)}
                      </p>
                    </div>
                    {Number.isFinite(item.unitPriceKobo) && Number.isFinite(item.quantity) && (
                      <p className="confirmation-item-total">
                        {formatOrderAmount(item.unitPriceKobo * item.quantity)}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section className="confirmation-totals" aria-labelledby="confirmation-totals-heading">
              <h3 id="confirmation-totals-heading" className="confirmation-subsection-title">
                {t('checkout.orderSummary')}
              </h3>
              <dl className="confirmation-totals-list">
                <div className="confirmation-totals-row">
                  <dt>{t('checkout.subtotal')}</dt>
                  <dd>{formatOrderAmount(order.subtotalKobo)}</dd>
                </div>
                <div className="confirmation-totals-row">
                  <dt>{t('checkout.shipping')}</dt>
                  <dd>{formatOrderAmount(order.shippingKobo)}</dd>
                </div>
                {Number.isFinite(order.taxKobo) && (
                  <div className="confirmation-totals-row">
                    <dt>{t('order.tax')}</dt>
                    <dd>{formatOrderAmount(order.taxKobo)}</dd>
                  </div>
                )}
                {Number.isFinite(order.discountKobo) && (
                  <div className="confirmation-totals-row">
                    <dt>{t('checkout.welcomeDiscount')}</dt>
                    <dd>−{formatOrderAmount(order.discountKobo)}</dd>
                  </div>
                )}
                {order.specialDeliveryLines && order.specialDeliveryLines.length > 0 && (
                  <div className="confirmation-totals-row">
                    <dt>{t('account.specialDeliveryFee')}</dt>
                    <dd>{t('order.includedInShipping')}</dd>
                  </div>
                )}
                <div className="confirmation-totals-row confirmation-totals-grand">
                  <dt>{t('checkout.total')}</dt>
                  <dd>{formatOrderAmount(order.totalKobo)}</dd>
                </div>
              </dl>
            </section>
          </section>

          <aside className="confirmation-sidebar" aria-labelledby="confirmation-order-summary-heading">
            <div className="confirmation-next-steps">
              <h2 id="confirmation-order-summary-heading" className="confirmation-section-title">
                {t('order.orderSummarySidebar')}
              </h2>
              <p>
                {t('order.itemsCount', { count: itemCount, itemLabel, currency: orderCurrency || t('order.currencyUnavailable') })}
              </p>
              <div className="confirmation-actions">
                <Link to="/account/orders" className="btn btn-secondary">
                  <ArrowLeft size={16} aria-hidden="true" />
                  {t('order.allOrders')}
                </Link>
                <Link to="/shop" className="btn btn-primary">
                  {t('checkout.returnToShop')}
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
