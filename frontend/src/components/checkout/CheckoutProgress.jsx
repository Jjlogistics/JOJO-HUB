import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function CheckoutProgress({
  hasSpecialDelivery,
  deliverySubmitted,
  specialDeliveryEvaluated,
}) {
  const { t } = useTranslation()
  const steps = hasSpecialDelivery
    ? [
        { id: 'address', label: t('checkout.deliveryAddress') },
        { id: 'special', label: t('product.specialDelivery') },
        { id: 'review', label: t('checkout.reviewOrder') },
      ]
    : [
        { id: 'address', label: t('checkout.deliveryAddress') },
        { id: 'review', label: t('checkout.reviewOrder') },
      ]

  const currentStep = (() => {
    if (!deliverySubmitted) return 'address'
    if (hasSpecialDelivery && !specialDeliveryEvaluated) return 'special'
    return 'review'
  })()

  const stepOrder = { address: 0, special: 1, review: hasSpecialDelivery ? 2 : 1 }
  const currentIndex = stepOrder[currentStep] ?? 0

  return (
    <nav
      className="checkout-progress"
      aria-label={t('checkout.progress')}
      role="navigation"
    >
      <ol className="checkout-progress-steps">
        {steps.map((step, index) => {
          const isCompleted = index < currentIndex
          const isCurrent = index === currentIndex
          const isUpcoming = index > currentIndex

          let status
          if (isCompleted) status = 'completed'
          else if (isCurrent) status = 'current'
          else status = 'upcoming'

          return (
            <li
              key={step.id}
              className={`checkout-progress-step checkout-progress-step--${status}`}
            >
              <div className="checkout-progress-step-circle" aria-hidden="true">
                {isCompleted && <Check size={14} />}
                {!isCompleted && <span className="checkout-progress-step-number">{index + 1}</span>}
              </div>
              <span className="checkout-progress-step-label">{step.label}</span>
              <span
                className="checkout-progress-step-status"
                aria-hidden="true"
              >
                {isCompleted && t('checkout.completed')}
                {isCurrent && t('checkout.current')}
                {isUpcoming && t('checkout.upcoming')}
              </span>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}