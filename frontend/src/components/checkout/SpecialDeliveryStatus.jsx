import {
  AlertTriangle,
  CheckCircle2,
  Home,
  Store,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function SpecialDeliveryStatus({
  specialDeliveryLines,
  evaluation,
  country,
  deliveryMethod,
  onDeliveryMethodChange,
}) {
  const { t } = useTranslation()
  if (!specialDeliveryLines || specialDeliveryLines.length === 0) {
    return null
  }

  const destinationName = country?.name || t('common.notProvided')

  return (
    <section
      className="checkout-section checkout-special-delivery"
      aria-labelledby="checkout-special-delivery-heading"
    >
      <h2
        id="checkout-special-delivery-heading"
        className="checkout-section-title"
      >
        {t('product.specialDelivery')}
      </h2>

      <ul className="checkout-special-items">
        {specialDeliveryLines.map(({ item, option }) => (
          <li key={item.key} className="checkout-special-item">
            <span className="checkout-special-item-name">
              {item.productName}
            </span>
            <span className="checkout-special-item-detail">
              {option.name} · {t('checkout.estimatedTime', { time: option.deliveryTime })}
            </span>
            <span className="checkout-special-item-destinations">
              {t('checkout.destinations', { countries: option.countries.join(', ') })}
            </span>
          </li>
        ))}
      </ul>

      {evaluation.stage === 'evaluating' && (
        <p className="checkout-special-status" role="status">
          {t('checkout.specialDeliveryEvaluating', { destination: destinationName })}
        </p>
      )}

      {evaluation.stage === 'evaluated' && evaluation.eligible && (
        <p
          className="checkout-special-result checkout-special-result--eligible"
          role="status"
        >
          <CheckCircle2 size={16} aria-hidden="true" />
          {t('checkout.specialDeliveryAvailable', { destination: destinationName })}
        </p>
      )}

      {evaluation.stage === 'evaluated' && !evaluation.eligible && (
        <div className="checkout-special-result checkout-special-result--unavailable">
          <p role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            {t('checkout.specialDeliveryUnavailable', {
              destination: destinationName,
              count: evaluation.ineligibleCount,
              itemLabel: evaluation.ineligibleCount === 1 ? 'item' : 'items',
            })}
          </p>
          <fieldset className="checkout-delivery-method">
            <legend>{t('checkout.howHandle')}</legend>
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
                  {t('checkout.homeDelivery')}
                </span>
                <span className="checkout-method-note">
                  {t('checkout.homeDeliveryNote', { destination: destinationName })}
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
                  {t('checkout.storePickup')}
                </span>
                <span className="checkout-method-note">
                  {t('checkout.pickupNote')}
                </span>
              </span>
            </label>
          </fieldset>
        </div>
      )}
    </section>
  )
}
