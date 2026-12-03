import ProductImage from '../common/ProductImage'
import CurrencyNotice from '../common/CurrencyNotice'
import {
  formatPersonalizationLabel,
  formatPersonalizationValue,
} from '../../utils/formatters'
import {
  calculateOrderTotal,
  hasUnavailableCartPrices,
  resolveCartLinePrice,
} from '../../utils/cartPricing'
import { useCurrency } from '../../hooks/useCurrency'
import { useTranslation } from 'react-i18next'

export default function CheckoutSummary({
  cartItems,
  subtotals,
  shippingLabel,
  shippingFee = null,
  originalShippingFee = null,
  freeShippingDiscountKobo = 0,
  welcomePromotion = null,
  authoritativeSubtotalKobo = null,
  promotionPreview = null,
  landedCostBreakdown = null,
}) {
  const { t } = useTranslation()
  const { formatPrice, convert, currency } = useCurrency()
  const hasShippingFee = shippingFee !== null
  const subtotalEntries = Object.entries(subtotals || {})

  // Shipping is always calculated in NGN (kobo) by the backend
  const SHIPPING_CURRENCY = 'NGN'

  // One notice per source currency in the order:
  // line items and the shipping fee can originate
  // in different currencies.
  const sourceCurrencies = [
    ...new Set([
      ...(authoritativeSubtotalKobo !== null
        ? [SHIPPING_CURRENCY]
        : subtotalEntries.map(([sourceCurrency]) => sourceCurrency)),
      ...(hasShippingFee ? [SHIPPING_CURRENCY] : []),
    ]),
  ]

  // A single total is only shown when every source
  // amount converts to the display currency with a
  // verified rate. Otherwise the total stays
  // unavailable instead of mixing currencies.
  const cartTotal = hasUnavailableCartPrices(cartItems) ? null : calculateOrderTotal(
    subtotals,
    hasShippingFee ? shippingFee / 100 : null,
    SHIPPING_CURRENCY,
    convert,
  )
  const dutiesTotalKobo = landedCostBreakdown?.status === 'verified' ? (landedCostBreakdown.totalKobo || 0) : 0
  const total = authoritativeSubtotalKobo !== null && hasShippingFee
    ? formatPrice(
        (
          authoritativeSubtotalKobo -
          (welcomePromotion?.discountKobo || 0) +
          shippingFee +
          dutiesTotalKobo
        ) / 100,
        SHIPPING_CURRENCY,
      ).text
    : cartTotal === null
      ? null
      : formatPrice(cartTotal + (dutiesTotalKobo / 100), currency).text

  return (
    <aside className="checkout-summary" aria-labelledby="checkout-summary-heading">
      <h2 id="checkout-summary-heading" className="checkout-summary-title">
        {t('checkout.orderSummary')}
      </h2>

      <ul className="checkout-summary-items">
        {cartItems.map((item) => {
          const variants = Object.entries(item.selectedVariants || {})
          const personalization = Object.entries(item.personalization || {})
          // Price from the trusted catalog, not the stored line.
          const { price: unitPrice, currency: lineCurrency } =
            resolveCartLinePrice(item)
          const unitPriceDisplay = unitPrice === null
            ? { text: t('cart.priceUnavailable') }
            : formatPrice(unitPrice, lineCurrency)
          const lineTotalDisplay = unitPrice === null
            ? { text: t('cart.priceUnavailable') }
            : formatPrice(unitPrice * item.quantity, lineCurrency)

          return (
            <li key={item.key} className="checkout-summary-item">
              <span className="checkout-summary-item-image">
                <ProductImage src={item.image} alt={item.productName} />
              </span>
              <div className="checkout-summary-item-details">
                <p className="checkout-summary-item-name">
                  {item.productName}
                </p>
                {variants.length > 0 && (
                  <ul className="checkout-summary-item-options">
                    {variants.map(([name, value]) => (
                      <li key={name}>
                        {name}: {value}
                      </li>
                    ))}
                  </ul>
                )}
                {personalization.length > 0 && (
                  <ul className="checkout-summary-item-options">
                    {personalization.map(([field, value]) => (
                      <li key={field}>
                        {formatPersonalizationLabel(field)}:{' '}
                        {formatPersonalizationValue(value)}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="checkout-summary-item-meta">
                  {unitPrice === null
                    ? unitPriceDisplay.text
                    : `${item.quantity} × ${unitPriceDisplay.text}`}
                </p>
              </div>
              <span className="checkout-summary-item-total">
                {lineTotalDisplay.text}
              </span>
            </li>
          )
        })}
      </ul>

      <dl className="checkout-summary-rows">
        {authoritativeSubtotalKobo !== null ? (
          <div className="checkout-summary-row">
            <dt className="checkout-summary-label">{t('checkout.subtotal')}</dt>
            <dd className="checkout-summary-value">
              {formatPrice(authoritativeSubtotalKobo / 100, SHIPPING_CURRENCY).text}
            </dd>
          </div>
        ) : subtotalEntries.map(([sourceCurrency, amount]) => (
          <div className="checkout-summary-row" key={sourceCurrency}>
            <dt className="checkout-summary-label">
              {t('checkout.subtotal')}
              {subtotalEntries.length > 1
                ? ` (${sourceCurrency})`
                : ''}
            </dt>
            <dd className="checkout-summary-value">
              {formatPrice(amount, sourceCurrency).text}
            </dd>
          </div>
        ))}
        {welcomePromotion?.discountKobo > 0 && (
          <div className="checkout-summary-row">
            <dt className="checkout-summary-label">{t('checkout.welcomeDiscount')}</dt>
            <dd className="checkout-summary-value">
              -{formatPrice(welcomePromotion.discountKobo / 100, SHIPPING_CURRENCY).text}
            </dd>
          </div>
        )}
        {freeShippingDiscountKobo > 0 && (
          <div className="checkout-summary-row">
            <dt className="checkout-summary-label">{t('checkout.freeShippingDiscount')}</dt>
            <dd className="checkout-summary-value">
              -{formatPrice(freeShippingDiscountKobo / 100, SHIPPING_CURRENCY).text}
            </dd>
          </div>
        )}
        <div className="checkout-summary-row">
          <dt className="checkout-summary-label">{t('checkout.shipping')}</dt>
          <dd className="checkout-summary-value checkout-summary-shipping">
            {hasShippingFee
              ? formatPrice(shippingFee / 100, SHIPPING_CURRENCY).text
              : shippingLabel}
          </dd>
        </div>
        {landedCostBreakdown?.status === 'verified' && (landedCostBreakdown.lines || []).map((line) => (
          <div className="checkout-summary-row" key={line.key}>
            <dt className="checkout-summary-label">{t(`checkout.${line.key}`)}</dt>
            <dd className="checkout-summary-value">
              {formatPrice(line.amountKobo / 100, SHIPPING_CURRENCY).text}
            </dd>
          </div>
        ))}
        {landedCostBreakdown?.status === 'unavailable' && (
          <div className="checkout-summary-row">
            <dt className="checkout-summary-label">{t('checkout.importDuties')}</dt>
            <dd className="checkout-summary-value">
              {t('checkout.dutiesPending')}
            </dd>
          </div>
        )}
        {freeShippingDiscountKobo > 0 && originalShippingFee !== null && (
          <div className="checkout-summary-row">
            <dt className="checkout-summary-label">{t('checkout.originalShipping')}</dt>
            <dd className="checkout-summary-value">
              {formatPrice(originalShippingFee / 100, SHIPPING_CURRENCY).text}
            </dd>
          </div>
        )}
      </dl>

      {promotionPreview?.status === 'loading' && (
        <p className="checkout-summary-note" role="status">
          {t('cart.checkingPromotions')}
        </p>
      )}
      {promotionPreview?.status === 'error' && (
        <p className="checkout-summary-note" role="status">
          {t('checkout.promotionUnavailable')}
        </p>
      )}

      {sourceCurrencies.map((sourceCurrency) => (
        <CurrencyNotice
          key={sourceCurrency}
          sourceCurrency={sourceCurrency}
        />
      ))}

      <div className="checkout-summary-divider" aria-hidden="true" />

      <div className="checkout-summary-total">
        <span className="checkout-summary-total-label">{t('checkout.total')}</span>
        <span
          className={`checkout-summary-total-value${
            total === null ? ' checkout-summary-total-unavailable' : ''
          }`}
        >
          {total === null
            ? t('common.unavailable')
            : total}
        </span>
      </div>
      <p className="checkout-summary-note">
        {total === null
          ? t('home.totalUnavailableExchange', { currency })
          : hasShippingFee
            ? t('home.shippingEstimate')
            : t('home.totalAfterDelivery')}
      </p>
    </aside>
  )
}
