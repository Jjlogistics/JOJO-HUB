import { Link } from 'react-router-dom'
import { Truck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function ProductDelivery({ deliveryOption }) {
  const { t } = useTranslation()
  return (
    <section className="product-section product-delivery" aria-labelledby="product-delivery-heading">
      <h2 id="product-delivery-heading" className="product-section-title">
        {t('product.deliveryHeading')}
      </h2>
      <ul className="product-delivery-list">
        <li className="product-delivery-item">
          <Truck size={18} aria-hidden="true" />
          <span>
            {t('product.shippingAvailability')}
          </span>
        </li>
        {deliveryOption && (
          <>
            <li className="product-delivery-item">
              <span className="product-delivery-label">{t('product.estimatedDelivery')}</span>
              <span className="product-delivery-value">{deliveryOption.deliveryTime}</span>
            </li>
            <li className="product-delivery-item">
              <span className="product-delivery-label">{t('product.availableDestinations')}</span>
              <span className="product-delivery-value">{deliveryOption.countries.join(', ')}</span>
            </li>
          </>
        )}
        <li className="product-delivery-item">
          <span>
            {t('product.shippingAtCheckout')}
          </span>
        </li>
      </ul>
      {deliveryOption && (
        <Link to={deliveryOption.route} className="product-delivery-link">
          {t('product.learnSpecialDelivery')}
        </Link>
      )}
    </section>
  )
}