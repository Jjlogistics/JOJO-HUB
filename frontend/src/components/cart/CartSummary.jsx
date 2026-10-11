import { Link } from 'react-router-dom'
import { useCurrency } from '../../hooks/useCurrency'
import CurrencyNotice from '../common/CurrencyNotice'
import { hasUnavailableCartPrices } from '../../utils/cartPricing'

export default function CartSummary({ subtotals, cartItems = [] }) {
  const { formatPrice } = useCurrency()
  const entries = Object.entries(subtotals || {})
  const hasUnavailablePrices = hasUnavailableCartPrices(cartItems)

  return (
    <aside className="cart-summary" aria-labelledby="cart-summary-heading">
      <h2 id="cart-summary-heading" className="cart-summary-title">
        Order Summary
      </h2>
      <dl className="cart-summary-rows">
        {entries.map(([sourceCurrency, amount]) => (
          <div className="cart-summary-row" key={sourceCurrency}>
            <dt className="cart-summary-label">
              Subtotal
              {entries.length > 1 ? ` (${sourceCurrency})` : ''}
            </dt>
            <dd className="cart-summary-value">
              {formatPrice(amount, sourceCurrency).text}
            </dd>
          </div>
        ))}
        <div className="cart-summary-row">
          <dt className="cart-summary-label">Shipping</dt>
          <dd className="cart-summary-value cart-summary-shipping">
            Calculated at checkout
          </dd>
        </div>
      </dl>
      <div className="cart-summary-divider" aria-hidden="true" />
      <div className="cart-summary-total">
        <span className="cart-summary-total-label">Total</span>
        <span className="cart-summary-total-value">
          {hasUnavailablePrices ? 'Price unavailable' : null}
          {!hasUnavailablePrices && entries.map(([sourceCurrency, amount]) => (
            <span
              key={sourceCurrency}
              className="cart-summary-total-amount"
            >
              {formatPrice(amount, sourceCurrency).text}
            </span>
          ))}
        </span>
      </div>
      {entries.map(([sourceCurrency]) => (
        <CurrencyNotice
          key={sourceCurrency}
          sourceCurrency={sourceCurrency}
        />
      ))}
      <p className="cart-summary-note">
        Shipping fees are calculated after you provide your
        delivery address.
      </p>
      {hasUnavailablePrices ? (
        <p className="cart-summary-note" role="status">
          Remove items without a confirmed catalog price before continuing.
        </p>
      ) : (
        <Link to="/checkout" className="btn btn-primary cart-summary-checkout">
          Proceed to Checkout
        </Link>
      )}
    </aside>
  )
}
