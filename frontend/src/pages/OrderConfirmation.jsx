import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CheckCircle2, Package, Clock, MapPin, CreditCard, RefreshCw, Loader2, XCircle, Undo2 } from 'lucide-react'
import SEO from '../components/seo/SEO'
import Breadcrumbs from '../components/seo/Breadcrumbs'
import { useAuth } from '../hooks/useAuth'
import { getCountryByCode } from '../data/countries'
import { getStandardDeliveryEstimate } from '../utils/deliveryEstimate'
import { getPageMetadata } from '../config/site'
import { getApiErrorMessage } from '../utils/apiErrors'
import {
  getCustomerOrderById,
  initiateKorapayPayment,
} from '../services/orderService'
import { openKorapaySandboxCheckout } from '../services/korapayCheckout'
import { useCurrency } from '../hooks/useCurrency'
import { useTranslation } from 'react-i18next'
import i18n from '../i18n'
import {
  getFulfillmentStatusLabel,
  getOrderDisplayState,
  ORDER_DISPLAY_STATES,
} from '../utils/orderDisplay'

export default function OrderConfirmation() {
  const { t } = useTranslation()
  const location = useLocation()
  const { user } = useAuth()
  const { formatPrice } = useCurrency()
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [paymentLoading, setPaymentLoading] = useState(false)
  const [paymentNotice, setPaymentNotice] = useState('')
  const [paymentError, setPaymentError] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    const stateOrder = location.state?.order
    const orderId = typeof stateOrder?.orderId === 'string'
      ? stateOrder.orderId
      : typeof stateOrder?.id === 'string'
        ? stateOrder.id
        : null

    let cancelled = false

    async function loadOrder() {
      setOrder(null)
      setError('')
      setLoading(true)

      if (!user?.uid) {
        if (!cancelled) {
          setError(t('order.signInToViewOrderConfirmation'))
          setLoading(false)
        }
        return
      }

      if (!orderId) {
        if (!cancelled) {
          setError(t('order.noOrderFound'))
          setLoading(false)
        }
        return
      }

      try {
        const customerOrder = await getCustomerOrderById(orderId)
        if (cancelled) return
        if (customerOrder && (customerOrder.id === orderId || customerOrder.orderId === orderId)) {
          setOrder(customerOrder)
        } else {
          setError(t('order.noOrderFound'))
        }
      } catch (err) {
        if (cancelled) return
        setError(getApiErrorMessage(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadOrder()
    return () => { cancelled = true }
  }, [location.state, user?.uid, t])

  async function refreshOrderStatus({ preserveNotice = false } = {}) {
    const orderId = order?.id || order?.orderId
    if (!user?.uid || !orderId || refreshing) return
    setRefreshing(true)
    setPaymentError('')
    try {
      const latestOrder = await getCustomerOrderById(orderId)
      if (!latestOrder) {
        setPaymentError(t('order.paymentFailedNotice'))
        return
      }
      setOrder(latestOrder)
      if (!preserveNotice || latestOrder.paymentStatus === 'paid') setPaymentNotice('')
    } catch (refreshError) {
      setPaymentError(getApiErrorMessage(refreshError))
    } finally {
      setRefreshing(false)
    }
  }

  async function startSandboxPayment() {
    const orderId = order?.id || order?.orderId
    if (!user?.uid || !orderId || paymentLoading) return
    setPaymentLoading(true)
    setPaymentError('')
    setPaymentNotice('')
    try {
      const checkout = await initiateKorapayPayment({ orderId })
      setOrder((currentOrder) => ({
        ...currentOrder,
        payment: {
          ...currentOrder.payment,
          korapay: {
            provider: 'korapay',
            environment: 'sandbox',
            reference: checkout.reference,
          },
        },
      }))
      await openKorapaySandboxCheckout(checkout, {
        onClose: () => {
          setPaymentNotice(t('order.checkoutClosed'))
          void refreshOrderStatus({ preserveNotice: true })
        },
        onPending: () => setPaymentNotice(t('order.paymentProcessingNotice')),
        onFailed: () => {
          setPaymentNotice(t('order.paymentFailedNotice'))
          void refreshOrderStatus({ preserveNotice: true })
        },
        onSuccess: () => {
          setPaymentNotice(t('order.paymentSubmittedNotice'))
          void refreshOrderStatus({ preserveNotice: true })
        },
      })
      setPaymentNotice(t('order.sandboxOpenNotice'))
    } catch {
      setPaymentError(t('order.sandboxCheckoutFailed'))
    } finally {
      setPaymentLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="confirmation-page">
        <div className="container">
          <div className="confirmation-loading" role="status">
            <span className="auth-spinner" aria-hidden="true" />
            <span>{t('order.confirmationLoading')}</span>
          </div>
        </div>
      </div>
    )
  }

  if (error || !order) {
    return (
      <div className="confirmation-page">
        <div className="container">
          <SEO title={t('account.orderNotFound')} description="" canonical="/checkout/confirmation" robots="noindex,nofollow" />
          <div className="confirmation-error" role="alert">
            <div className="confirmation-error-icon" aria-hidden="true">
              <Package size={48} />
            </div>
            <h1>{t('account.orderNotFound')}</h1>
            <p>{error || t('account.noOrderInfo')}</p>
            <div className="confirmation-actions">
              <Link to="/shop" className="btn btn-primary">
                {t('checkout.returnToShop')}
              </Link>
              <Link to="/account/orders" className="btn btn-secondary">
                {t('account.viewOrders')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const metadata = getPageMetadata('confirmation')
  const deliveryAddress = order.deliveryAddress || {}
  const country = deliveryAddress.country
    ? getCountryByCode(deliveryAddress.country)
    : null

  const formatDate = (dateString) => {
    if (!dateString) return ''
    const date = new Date(dateString)
    return date.toLocaleDateString(i18n.language, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const getStatusLabel = (status) => {
    switch (status) {
      case 'created': return t('order.orderCreated')
      case 'pending_payment': return t('order.pending')
      case 'paid': return t('order.paid')
      case 'processing': return t('order.processing')
      case 'shipped': return t('order.shipped')
      case 'delivered': return t('order.delivered')
      case 'cancelled': return t('order.cancelled')
      case 'failed': return t('order.paymentFailed')
      case 'expired': return t('order.expired')
      case 'refunded': return t('order.refunded')
      default: return status
    }
  }

  const getPaymentStatusLabel = (status) => {
    switch (status) {
      case 'unpaid': return t('order.pending')
      case 'processing': return t('order.paymentProcessing')
      case 'paid': return t('order.paid')
      case 'failed': return t('order.paymentFailed')
      case 'expired': return t('order.expired')
      case 'cancelled': return t('order.cancelled')
      case 'refunded': return t('order.refunded')
      default: return status
    }
  }

  const breadcrumbItems = [
    { label: t('navigation.home'), path: '/' },
    { label: t('checkout.title'), path: '/checkout' },
    { label: t('account.orderStatus'), path: '/checkout/confirmation' },
  ]

  // The headline, the icon and the copy all read from one derived state so
  // a cancelled or expired order can never be presented as a successful one.
  const displayState = getOrderDisplayState(order)
  const headlineKey = {
    [ORDER_DISPLAY_STATES.paid]: 'order.confirmed',
    [ORDER_DISPLAY_STATES.refunded]: 'order.refunded',
    [ORDER_DISPLAY_STATES.processing]: 'order.processing',
    [ORDER_DISPLAY_STATES.failed]: 'order.failed',
    [ORDER_DISPLAY_STATES.expired]: 'order.expired',
    [ORDER_DISPLAY_STATES.cancelled]: 'order.cancelled',
    [ORDER_DISPLAY_STATES.pending]: 'order.pending',
    [ORDER_DISPLAY_STATES.unknown]: 'order.pending',
  }[displayState]
  const subtitleKey = {
    [ORDER_DISPLAY_STATES.paid]: 'order.paymentConfirmedText',
    [ORDER_DISPLAY_STATES.refunded]: 'order.paymentRefundedText',
    [ORDER_DISPLAY_STATES.processing]: 'order.paymentProcessingText',
    [ORDER_DISPLAY_STATES.failed]: 'order.paymentFailedText',
    [ORDER_DISPLAY_STATES.expired]: 'order.expiredText',
    [ORDER_DISPLAY_STATES.cancelled]: 'order.cancelledText',
    [ORDER_DISPLAY_STATES.pending]: 'order.paymentUnpaidText',
    [ORDER_DISPLAY_STATES.unknown]: 'order.paymentUnpaidText',
  }[displayState]
  const StateIcon = {
    [ORDER_DISPLAY_STATES.paid]: CheckCircle2,
    [ORDER_DISPLAY_STATES.refunded]: Undo2,
    [ORDER_DISPLAY_STATES.processing]: Clock,
    [ORDER_DISPLAY_STATES.failed]: XCircle,
    [ORDER_DISPLAY_STATES.expired]: XCircle,
    [ORDER_DISPLAY_STATES.cancelled]: XCircle,
    [ORDER_DISPLAY_STATES.pending]: Clock,
    [ORDER_DISPLAY_STATES.unknown]: Clock,
  }[displayState]

  return (
    <div className="confirmation-page">
      <SEO
        title={metadata.title}
        description={metadata.description}
        canonical={metadata.canonical}
        robots={metadata.robots}
      />
      <div className="container">
        <nav className="confirmation-breadcrumbs" aria-label={t('common.breadcrumb')}>
          <Breadcrumbs items={breadcrumbItems} />
        </nav>

        <header className="confirmation-header">
          <div
            className={`confirmation-success-icon confirmation-icon-${displayState}`}
            aria-hidden="true"
          >
            <StateIcon size={48} />
          </div>
          <h1 className="confirmation-title">
            {t(headlineKey)}
          </h1>
          <p className="confirmation-subtitle">
            {t('account.orderNumber')}: <strong>{order.orderNumber}</strong>.{' '}
            {t(subtitleKey)}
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
                <dd>{formatDate(order.createdAt)}</dd>
              </div>
              <div className="confirmation-meta-item">
                <dt>{t('account.orderStatus')}</dt>
                <dd><span className="confirmation-status">{getStatusLabel(order.status)}</span></dd>
              </div>
              <div className="confirmation-meta-item">
                <dt>{t('order.paymentStatus')}</dt>
                <dd><span className="confirmation-payment-status">{getPaymentStatusLabel(order.paymentStatus)}</span></dd>
              </div>
              <div className="confirmation-meta-item">
                <dt>{t('account.fulfillmentStatus')}</dt>
                <dd>{getFulfillmentStatusLabel(order.fulfillmentStatus)}</dd>
              </div>
            </dl>

            <section className="confirmation-delivery" aria-labelledby="confirmation-delivery-heading">
              <h3 id="confirmation-delivery-heading" className="confirmation-subsection-title">
                <MapPin size={18} aria-hidden="true" />
                {t('checkout.deliveryAddress')}
              </h3>
              {deliveryAddress?.country && (
                <p className="confirmation-note" role="status">
                  <strong>{t('checkout.standardDeliveryEstimateLabel', 'Estimated delivery (business days):')}</strong>{" "}
                  {getStandardDeliveryEstimate(deliveryAddress.country)}
                </p>
              )}
              <address className="confirmation-address">
                <p>
                  {deliveryAddress.firstName} {deliveryAddress.lastName}
                </p>
                <p>{deliveryAddress.street}</p>
                {deliveryAddress.apartment && <p>{deliveryAddress.apartment}</p>}
                <p>
                  {deliveryAddress.city}, {deliveryAddress.stateRegion} {deliveryAddress.postalCode}
                </p>
                <p>{country?.name || deliveryAddress.country}</p>
                <p>{deliveryAddress.phone}</p>
              </address>
            </section>

            <section className="confirmation-items" aria-labelledby="confirmation-items-heading">
              <h3 id="confirmation-items-heading" className="confirmation-subsection-title">
                <Package size={18} aria-hidden="true" />
                {t('order.itemsOrdered')}
              </h3>
              <ul className="confirmation-items-list">
                {order.items?.map((item, index) => (
                  <li key={index} className="confirmation-item">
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
                        {t('order.qty')}: {item.quantity} × {formatPrice(item.unitPriceKobo / 100, 'NGN').text}
                      </p>
                    </div>
                    <p className="confirmation-item-total">
                      {formatPrice((item.unitPriceKobo * item.quantity) / 100, 'NGN').text}
                    </p>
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
                  <dd>{formatPrice(order.subtotalKobo / 100, 'NGN').text}</dd>
                </div>
                <div className="confirmation-totals-row">
                  <dt>{t('checkout.shipping')}</dt>
                  <dd>{formatPrice(order.shippingKobo / 100, 'NGN').text}</dd>
                </div>
                {order.specialDeliveryLines && order.specialDeliveryLines.length > 0 && (
                  <div className="confirmation-totals-row">
                    <dt>{t('account.specialDeliveryFee')}</dt>
                    <dd>{t('order.includedInShipping')}</dd>
                  </div>
                )}
                <div className="confirmation-totals-row confirmation-totals-grand">
                  <dt>{t('checkout.total')}</dt>
                  <dd>{formatPrice(order.totalKobo / 100, order.currency).text}</dd>
                </div>
              </dl>
            </section>
          </section>

          <aside className="confirmation-sidebar" aria-labelledby="confirmation-next-steps-heading">
            <div className="confirmation-next-steps">
              <h2 id="confirmation-next-steps-heading" className="confirmation-section-title">
                {t('order.whatHappensNext')}
              </h2>

              <ul className="confirmation-steps">
                <li className="confirmation-step">
                  <div className="confirmation-step-icon" aria-hidden="true"><Clock size={20} /></div>
                  <div className="confirmation-step-content">
                    <h4>{t('order.orderProcessing')}</h4>
                    <p>{t('order.orderProcessingText')}</p>
                  </div>
                </li>
                <li className="confirmation-step">
                  <div className="confirmation-step-icon" aria-hidden="true"><CreditCard size={20} /></div>
                  <div className="confirmation-step-content">
                    <h4>{t('order.payment')}</h4>
                    <p>{t('order.paymentText')}</p>
                  </div>
                </li>
                <li className="confirmation-step">
                  <div className="confirmation-step-icon" aria-hidden="true"><MapPin size={20} /></div>
                  <div className="confirmation-step-content">
                    <h4>{t('order.shipment')}</h4>
                    <p>{t('order.shipmentText')}</p>
                  </div>
                </li>
              </ul>

              <div className="confirmation-actions">
                {order.status === 'pending_payment' &&
                  order.paymentStatus === 'unpaid' &&
                  !order.payment?.korapay?.reference && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={startSandboxPayment}
                    disabled={paymentLoading}
                  >
                    {paymentLoading ? <Loader2 size={16} aria-hidden="true" /> : <CreditCard size={16} aria-hidden="true" />}
                    {paymentLoading ? t('order.openingSandbox') : t('order.payWithKora')}
                  </button>
                )}
                {order.status === 'pending_payment' &&
                  order.paymentStatus === 'unpaid' &&
                  order.payment?.korapay?.reference && (
                    <p className="confirmation-note" role="status">
                      {t('order.sandboxSessionIssued')}
                    </p>
                  )}
                {(order.status === 'pending_payment' || order.paymentStatus === 'processing') && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={refreshOrderStatus}
                    disabled={refreshing}
                  >
                    {refreshing ? <Loader2 size={16} aria-hidden="true" /> : <RefreshCw size={16} aria-hidden="true" />}
                    {refreshing ? t('order.checking') : t('order.refreshPaymentStatus')}
                  </button>
                )}
                <Link to="/account/orders" className="btn btn-primary">
                  {t('account.viewOrders')}
                </Link>
                <Link to="/shop" className="btn btn-secondary">
                  <RefreshCw size={16} aria-hidden="true" />
                  {t('checkout.returnToShop')}
                </Link>
              </div>

              {paymentNotice && <p className="confirmation-note" role="status">{paymentNotice}</p>}
              {paymentError && <p className="confirmation-note" role="alert">{paymentError}</p>}
              <p className="confirmation-note">
                {t('order.sandboxNote')}
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
