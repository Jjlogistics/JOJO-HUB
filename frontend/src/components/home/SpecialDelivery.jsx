import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { getSpecialDeliveryOptions } from '../../data/specialDelivery'
import SpecialDeliveryCard from './SpecialDeliveryCard'
import { useTranslation } from 'react-i18next'

export default function SpecialDelivery() {
  const { t } = useTranslation()
  const options = getSpecialDeliveryOptions()

  return (
    <section className="special-delivery" aria-labelledby="special-delivery-heading">
      <div className="container">
        <header className="special-delivery-header">
          <div className="special-delivery-header-content">
            <span className="special-delivery-eyebrow">
              {t('home.specialDeliveryEyebrow')}
            </span>
            <h2 id="special-delivery-heading" className="special-delivery-heading">
              {t('home.specialDeliveryTitle')}
            </h2>
            <p className="special-delivery-supporting">
              {t('home.specialDeliveryText')}
            </p>
            <Link
              to="/special-delivery"
              className="special-delivery-cta"
              aria-label={t('home.specialDeliveryCta')}
            >
              {t('home.specialDeliveryCta')}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </header>
        <div className="special-delivery-grid" role="list">
          {options.map((option) => (
            <div key={option.id} className="special-delivery-grid-item" role="listitem">
              <SpecialDeliveryCard option={option} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}