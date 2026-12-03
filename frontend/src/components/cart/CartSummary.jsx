import { Link } from 'react-router-dom'
import { useCurrency } from '../../hooks/useCurrency'
import CurrencyNotice from '../common/CurrencyNotice'
import { hasUnavailableCartPrices } from '../../utils/cartPricing'
import { useTranslation } from 'react-i18next'

function hasServerUnavailable(items = []) {
  return items.some((item) => item?.purchasable === false || !Number.isSafeInteger(item?.unitPriceKobo))
}

export default function CartSummary({
  subtotals,
  cartItems = [],
  promotionPreview = null,
  isServerCart = false,
  serverSubtotalKobo = null,
}) {
  const { t } = useTranslation()
  const { formatPrice } = useCurrency()
  const hasAuthoritativePreview = promotionPreview?.status === 'ready'
  const hasUnavailablePrices = isServerCart ? hasServerUnavailable(cartItems) : hasUnavailableCartPrices(cartItems)
  const serverBase = isServerCart && Number.isSafeInteger(serverSubtotalKobo) ? serverSubtotalKobo : null
  const entries = hasAuthoritativePreview
    ? [['NGN', promotionPreview.subtotalKobo / 100]]
    : serverBase !== null
      ? [['NGN', serverBase / 100]]
      : Object.entries(subtotals || {})
  const welcomePromotion = hasAuthoritativePreview ? promotionPreview.welcomePromotion : null

  return (
    <aside className="cart-summary" aria-labelledby="cart-summary-heading">
      <h2 id="cart-summary-heading" className="cart-summary-title">
        {t('checkout.orderSummary')}
      </h2>
      <div aria-live="polite" aria-atomic="true" className="sr-only" id="cart-summary-live">
        {hasAuthoritativePreview && welcomePromotion?.discountKobo > 0 && t('cart.welcomeDiscountApplied', { discount: formatPrice(welcomePromotion.discountKobo / 100, 'NGN').text })}
        {hasUnavailablePrices && t('cart.checkoutUnavailable')}
        {!hasUnavailablePrices && t('cart.checkoutAvailable')}
      </div>
      <dl className="cart-summary-rows">
        {entries.map(([sourceCurrency, amount]) => (
          <div className="cart-summary-row" key={sourceCurrency}>
            <dt className="cart-summary-label">
              {t('checkout.subtotal')}
              {entries.length > 1 ? ` (${sourceCurrency})` : ''}
            </dt>
            <dd className="cart-summary-value">
              {formatPrice(amount, sourceCurrency).text}
            </dd>
          </div>
        ))}
        {welcomePromotion?.discountKobo > 0 && (
          <div className="cart-summary-row">
            <dt className="cart-summary-label">{t('cart.welcomeDiscount')}</dt>
            <dd className="cart-summary-value">
              -{formatPrice(welcomePromotion.discountKobo / 100, 'NGN').text}
            </dd>
          </div>
        )}
        <div className="cart-summary-row">
          <dt className="cart-summary-label">{t('cart.shipping')}</dt>
          <dd className="cart-summary-value cart-summary-shipping">
            {t('cart.calculatedAtCheckout')}
          </dd>
        </div>
      </dl>
      <div className="cart-summary-divider" aria-hidden="true" />
      <div className="cart-summary-total">
        <span className="cart-summary-total-label">{t('cart.total')}</span>
        <span className="cart-summary-total-value">
          {hasUnavailablePrices ? t('cart.priceUnavailable') : null}
          {!hasUnavailablePrices && hasAuthoritativePreview && (
            <span className="cart-summary-total-amount">
              {formatPrice((promotionPreview.subtotalKobo - (welcomePromotion?.discountKobo || 0)) / 100, 'NGN').text}
            </span>
          )}
          {!hasUnavailablePrices && !hasAuthoritativePreview && entries.map(([sourceCurrency, amount]) => (
            <span key={sourceCurrency} className="cart-summary-total-amount">
              {formatPrice(amount, sourceCurrency).text}
            </span>
          ))}
        </span>
      </div>
      {entries.map(([sourceCurrency]) => (
        <CurrencyNotice key={sourceCurrency} sourceCurrency={sourceCurrency} />
      ))}
      <p className="cart-summary-note">{t('cart.shippingThreshold')}</p>
      {promotionPreview?.status === 'loading' && (
        <p className="cart-summary-note" role="status">{t('cart.checkingPromotions')}</p>
      )}
      {promotionPreview?.status === 'error' && (
        <p className="cart-summary-note" role="status">{t('cart.promotionUnavailable')}</p>
      )}
      {hasUnavailablePrices ? (
        <p className="cart-summary-note" role="status">{t('cart.removeUnpriced')}</p>
      ) : (
        <Link to="/checkout" className="btn btn-primary cart-summary-checkout">
          {t('cart.proceedCheckout')}
        </Link>
      )}
    </aside>
  )
}
