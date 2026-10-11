import { Link } from 'react-router-dom'
import { ArrowRight, Clock, Globe } from 'lucide-react'

export default function SpecialDeliveryCard({ option }) {
  return (
    <article className="special-delivery-card">
      <Link to={option.route} className="special-delivery-card-link" aria-label={`Learn more about ${option.name} delivery`}>
        <div className="special-delivery-card-visual" role="img" aria-label={option.alt}>
          <img
            src={option.visual}
            alt={option.alt}
            className="special-delivery-image"
            loading="eager"
          />
          <span className={`special-delivery-badge special-delivery-badge--${option.badge.toLowerCase().replace(/[–/]/g, '-').replace(/\s+/g, '-')}`}>
            {option.badge}
          </span>
        </div>
        <div className="special-delivery-card-content">
          <h3 className="special-delivery-card-name">{option.name}</h3>
          <p className="special-delivery-card-desc">{option.description}</p>
          <div className="special-delivery-card-meta">
            <span className="special-delivery-meta-item" aria-label={`Delivery: ${option.deliveryTime}`}>
              <Clock size={14} aria-hidden="true" />
              {option.deliveryTime}
            </span>
            <span className="special-delivery-meta-item" aria-label={`Available in: ${option.countries.join(', ')}`}>
              <Globe size={14} aria-hidden="true" />
              {option.countries.join(' & ')}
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