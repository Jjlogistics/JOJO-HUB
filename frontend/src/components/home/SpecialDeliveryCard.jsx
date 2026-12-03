import { Link } from 'react-router-dom'
import { ArrowRight, Clock, Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function SpecialDeliveryCard({ option }) {
  const { t } = useTranslation()
  const optionKey = `specialDelivery.options.${option.id}`
  const name = t(`${optionKey}.name`)
  const description = t(`${optionKey}.description`)
  const badge = t(`${optionKey}.badge`)
  const deliveryTimeLabel =
    option.deliveryTime === 'Same day / Next day'
      ? t('specialDelivery.deliveryTimes.sameNextDay')
      : t('specialDelivery.deliveryTimes.twoToFourDays')
  const countryLabels = option.countries
    .map((c) => (c === 'USA' ? t('specialDelivery.countries.usa') : t('specialDelivery.countries.canada')))
    .join(' & ')

  return (
    <article className="special-delivery-card">
      <Link to={option.route} className="special-delivery-card-link">
        <div className="special-delivery-card-visual">
            <img
              src={option.visual}
              alt={option.alt}
              className="special-delivery-image"
              loading="lazy"
              decoding="async"
            />
          <span className={`special-delivery-badge special-delivery-badge--${option.badge.toLowerCase().replace(/[–/]/g, '-').replace(/\s+/g, '-')}`}>
            {badge}
          </span>
        </div>
        <div className="special-delivery-card-content">
          <h3 className="special-delivery-card-name">
            {name}
            {/* Names the link for assistive technology without overriding the
                visible text, so the accessible name starts with the heading. */}
            <span className="sr-only">{t('common.viewAll')}</span>
          </h3>
          <p className="special-delivery-card-desc">{description}</p>
          <div className="special-delivery-card-meta">
            <span className="special-delivery-meta-item" aria-label={`Delivery: ${deliveryTimeLabel}`}>
              <Clock size={14} aria-hidden="true" />
              {deliveryTimeLabel}
            </span>
            <span className="special-delivery-meta-item" aria-label={`Available in: ${countryLabels}`}>
              <Globe size={14} aria-hidden="true" />
              {countryLabels}
            </span>
          </div>
        </div>
        <span className="special-delivery-card-arrow" aria-hidden="true">
          <ArrowRight size={18} />
        </span>
      </Link>
    </article>
  )
}