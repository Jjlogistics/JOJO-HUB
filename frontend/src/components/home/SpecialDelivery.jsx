import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { getSpecialDeliveryOptions } from '../../data/specialDelivery'
import SpecialDeliveryCard from './SpecialDeliveryCard'

export default function SpecialDelivery() {
  const options = getSpecialDeliveryOptions()

  return (
    <section className="special-delivery" aria-labelledby="special-delivery-heading">
      <div className="container">
        <header className="special-delivery-header">
          <div className="special-delivery-header-content">
            <span className="special-delivery-eyebrow">SPECIAL DELIVERY</span>
            <h2 id="special-delivery-heading" className="special-delivery-heading">
              Send Something Special, Sooner
            </h2>
            <p className="special-delivery-supporting">
              Selected gifts and treats are available for faster delivery to eligible locations in the USA and Canada.
            </p>
            <Link
              to="/special-delivery"
              className="special-delivery-cta"
              aria-label="Explore special delivery options"
            >
              Explore Special Delivery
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