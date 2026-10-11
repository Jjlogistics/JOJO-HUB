import { Truck } from 'lucide-react'
import { useCurrency } from '../../hooks/useCurrency'
import CurrencyNotice from '../common/CurrencyNotice'
import {
  FLAT_SHIPPING_FEE,
  FLAT_SHIPPING_CURRENCY,
} from '../../config/delivery'

export default function ShippingStatus({ evaluation, country }) {
  const { formatPrice } = useCurrency()
  const destinationName = country?.name || 'your destination'

  return (
    <section
      className="checkout-section checkout-shipping-status"
      aria-labelledby="checkout-shipping-heading"
    >
      <h2 id="checkout-shipping-heading" className="checkout-section-title">
        <Truck size={19} aria-hidden="true" />
        Shipping
      </h2>

      {evaluation.stage === 'idle' && (
        <div className="checkout-shipping-state">
          <Truck size={20} className="checkout-shipping-icon" aria-hidden="true" />
          <div className="checkout-shipping-state-text">
            <p className="checkout-shipping-state-title">
              Calculated after delivery address
            </p>
            <p className="checkout-shipping-state-note">
              Shipping availability, methods, estimates, and costs depend on the
              product, seller, and destination. No shipping charge is applied
              before your delivery address is provided.
            </p>
          </div>
        </div>
      )}

      {evaluation.stage === 'evaluating' && (
        <p className="checkout-shipping-state-title" role="status">
          Evaluating delivery options…
        </p>
      )}

      {evaluation.stage === 'evaluated' && (
        <div className="checkout-shipping-state">
          <Truck size={20} className="checkout-shipping-icon" aria-hidden="true" />
          <div className="checkout-shipping-state-text">
            <p className="checkout-shipping-state-title">
              Shipping to {destinationName}
            </p>
            <p className="checkout-shipping-state-note">
              Flat shipping fee:{' '}
              {formatPrice(FLAT_SHIPPING_FEE, FLAT_SHIPPING_CURRENCY).text}
              . The fee is applied to your order total above.
              Delivery methods and estimates for{' '}
              {destinationName} are confirmed before payment.
            </p>
            <CurrencyNotice sourceCurrency={FLAT_SHIPPING_CURRENCY} />
          </div>
        </div>
      )}
    </section>
  )
}
