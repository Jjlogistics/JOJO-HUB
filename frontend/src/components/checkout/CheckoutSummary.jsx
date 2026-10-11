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
import { FLAT_SHIPPING_CURRENCY } from '../../config/delivery'
import { useCurrency } from '../../hooks/useCurrency'

export default function CheckoutSummary({
  cartItems,
  subtotals,
  shippingLabel,
  shippingFee = null,
}) {
  const { formatPrice, convert, currency } = useCurrency()
  const hasShippingFee = shippingFee !== null
  const subtotalEntries = Object.entries(subtotals || {})

  // One notice per source currency in the order:
  // line items and the shipping fee can originate
  // in different currencies.
  const sourceCurrencies = [
    ...new Set([
      ...subtotalEntries.map(([sourceCurrency]) => sourceCurrency),
      ...(hasShippingFee ? [FLAT_SHIPPING_CURRENCY] : []),
    ]),
  ]

  // A single total is only shown when every source
  // amount converts to the display currency with a
  // verified rate. Otherwise the total stays
  // unavailable instead of mixing currencies.
  const total = hasUnavailableCartPrices(cartItems) ? null : calculateOrderTotal(
    subtotals,
    hasShippingFee ? shippingFee : null,
    FLAT_SHIPPING_CURRENCY,
    convert,
  )

  return (
    <aside className="checkout-summary" aria-labelledby="checkout-summary-heading">
      <h2 id="checkout-summary-heading" className="checkout-summary-title">
        Order Summary
      </h2>

      <ul className="checkout-summary-items">
        {cartItems.map((item) => {
          const variants = Object.entries(item.selectedVariants || {})
          const personalization = Object.entries(item.personalization || {})
          // Price from the trusted catalog, not the stored line.
          const { price: unitPrice, currency: lineCurrency } =
            resolveCartLinePrice(item)
          const unitPriceDisplay = unitPrice === null
            ? { text: 'Price unavailable' }
            : formatPrice(unitPrice, lineCurrency)
          const lineTotalDisplay = unitPrice === null
            ? { text: 'Price unavailable' }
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
        {subtotalEntries.map(([sourceCurrency, amount]) => (
          <div className="checkout-summary-row" key={sourceCurrency}>
            <dt className="checkout-summary-label">
              Subtotal
              {subtotalEntries.length > 1
                ? ` (${sourceCurrency})`
                : ''}
            </dt>
            <dd className="checkout-summary-value">
              {formatPrice(amount, sourceCurrency).text}
            </dd>
          </div>
        ))}
        <div className="checkout-summary-row">
          <dt className="checkout-summary-label">Shipping</dt>
          <dd className="checkout-summary-value checkout-summary-shipping">
            {hasShippingFee
              ? `${formatPrice(shippingFee, FLAT_SHIPPING_CURRENCY).text} (flat rate)`
              : shippingLabel}
          </dd>
        </div>
      </dl>

      {sourceCurrencies.map((sourceCurrency) => (
        <CurrencyNotice
          key={sourceCurrency}
          sourceCurrency={sourceCurrency}
        />
      ))}

      <div className="checkout-summary-divider" aria-hidden="true" />

      <div className="checkout-summary-total">
        <span className="checkout-summary-total-label">Total</span>
        <span
          className={`checkout-summary-total-value${
            total === null ? ' checkout-summary-total-unavailable' : ''
          }`}
        >
          {total === null
            ? 'Unavailable'
            : formatPrice(total, currency).text}
        </span>
      </div>
      <p className="checkout-summary-note">
        {total === null
          ? `A single total in ${currency} is unavailable until verified exchange rates are configured for every currency in this order.`
          : hasShippingFee
            ? 'The flat shipping fee shown above is added to your order total.'
            : 'Final total will be updated after delivery costs are calculated.'}
      </p>
    </aside>
  )
}
