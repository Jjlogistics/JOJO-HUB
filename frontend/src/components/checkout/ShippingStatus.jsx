import { Clock, Truck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getStandardDeliveryEstimate } from '../../utils/deliveryEstimate'

export default function ShippingStatus({ evaluation, country, hasSpecialDelivery = false }) {
  const { t } = useTranslation()
  const destinationName = country?.name || t('common.notProvided')
  const destinationCode = country?.code || country?.name || ''
  const estimate = destinationCode ? getStandardDeliveryEstimate(destinationCode) : null
  const isUSA = estimate === '7–10 business days'

  return (
    <section
      className="checkout-section checkout-shipping-status"
      aria-labelledby="checkout-shipping-heading"
    >
      <h2 id="checkout-shipping-heading" className="checkout-section-title">
        <Truck size={19} aria-hidden="true" />
        {t('checkout.shipping')}
      </h2>

      {evaluation.stage === 'idle' && (
        <div className="checkout-shipping-state">
          <Truck size={20} className="checkout-shipping-icon" aria-hidden="true" />
          <div className="checkout-shipping-state-text">
            <p className="checkout-shipping-state-title">
              {t('checkout.shippingCalculated')}
            </p>
            <p className="checkout-shipping-state-note">
              {t('checkout.shippingNote')}
            </p>
          </div>
        </div>
      )}

      {evaluation.stage === 'evaluating' && (
        <p className="checkout-shipping-state-title" role="status">
          {t('checkout.shippingEvaluating')}
        </p>
      )}

      {evaluation.stage === 'evaluated' && (
        <div className="checkout-shipping-state">
          <Truck size={20} className="checkout-shipping-icon" aria-hidden="true" />
          <div className="checkout-shipping-state-text">
            <p className="checkout-shipping-state-title">
              {t('checkout.shippingTo', { destination: destinationName })}
            </p>
            <p className="checkout-shipping-state-note">
              {t('checkout.shippingFeeNote')}
            </p>
            {estimate && !hasSpecialDelivery && (
              <p className="checkout-shipping-state-note" role="status">
                <Clock size={14} aria-hidden="true" />{' '}
                {t('checkout.standardDeliveryEstimateLabel')}{' '}
                {isUSA ? t('checkout.deliveryEstimateUsa') : t('checkout.deliveryEstimateOutsideUsa')}
              </p>
            )}
            {hasSpecialDelivery && (
              <p className="checkout-shipping-state-note">
                {t('checkout.specialDeliveryEstimateNote')}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
