import {
  AlertTriangle,
  CheckCircle2,
  Home,
  Store,
} from 'lucide-react'

export default function SpecialDeliveryStatus({
  specialDeliveryLines,
  evaluation,
  country,
  deliveryMethod,
  onDeliveryMethodChange,
}) {
  if (!specialDeliveryLines || specialDeliveryLines.length === 0) {
    return null
  }

  const destinationName = country?.name || 'your destination'

  return (
    <section
      className="checkout-section checkout-special-delivery"
      aria-labelledby="checkout-special-delivery-heading"
    >
      <h2
        id="checkout-special-delivery-heading"
        className="checkout-section-title"
      >
        Special Delivery
      </h2>

      <ul className="checkout-special-items">
        {specialDeliveryLines.map(({ item, option }) => (
          <li key={item.key} className="checkout-special-item">
            <span className="checkout-special-item-name">
              {item.productName}
            </span>
            <span className="checkout-special-item-detail">
              {option.name} · Estimated: {option.deliveryTime}
            </span>
            <span className="checkout-special-item-destinations">
              Destinations: {option.countries.join(', ')}
            </span>
          </li>
        ))}
      </ul>

      {evaluation.stage === 'evaluating' && (
        <p className="checkout-special-status" role="status">
          Evaluating delivery availability for {destinationName}…
        </p>
      )}

      {evaluation.stage === 'evaluated' && evaluation.eligible && (
        <p
          className="checkout-special-result checkout-special-result--eligible"
          role="status"
        >
          <CheckCircle2 size={16} aria-hidden="true" />
          Preliminary check: special delivery is available to {destinationName}.
          Delivery times are estimates, and final serviceability is confirmed
          before fulfillment.
        </p>
      )}

      {evaluation.stage === 'evaluated' && !evaluation.eligible && (
        <div className="checkout-special-result checkout-special-result--unavailable">
          <p role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            Special delivery is not currently available to {destinationName} for{' '}
            {evaluation.ineligibleCount}{' '}
            {evaluation.ineligibleCount === 1 ? 'item' : 'items'} in your cart.
          </p>
          <fieldset className="checkout-delivery-method">
            <legend>How should these items be handled?</legend>
            <label className="checkout-method-option">
              <input
                type="radio"
                name="checkout-delivery-method"
                value="home"
                checked={deliveryMethod === 'home'}
                onChange={() => onDeliveryMethodChange('home')}
              />
              <span className="checkout-method-content">
                <span className="checkout-method-label">
                  <Home size={15} aria-hidden="true" />
                  Home Delivery
                </span>
                <span className="checkout-method-note">
                  Special-delivery items cannot be delivered to{' '}
                  {destinationName} at this time. Other items in your order can
                  continue to home delivery.
                </span>
              </span>
            </label>
            <label className="checkout-method-option">
              <input
                type="radio"
                name="checkout-delivery-method"
                value="pickup"
                checked={deliveryMethod === 'pickup'}
                onChange={() => onDeliveryMethodChange('pickup')}
              />
              <span className="checkout-method-content">
                <span className="checkout-method-label">
                  <Store size={15} aria-hidden="true" />
                  Store Pickup
                </span>
                <span className="checkout-method-note">
                  Store pickup locations are being finalized. Availability will
                  be confirmed for your area before payment.
                </span>
              </span>
            </label>
          </fieldset>
        </div>
      )}
    </section>
  )
}