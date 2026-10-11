import { Link } from 'react-router-dom'
import { Truck } from 'lucide-react'

export default function ProductDelivery({ deliveryOption }) {
  return (
    <section className="product-section product-delivery" aria-labelledby="product-delivery-heading">
      <h2 id="product-delivery-heading" className="product-section-title">
        Delivery
      </h2>
      <ul className="product-delivery-list">
        <li className="product-delivery-item">
          <Truck size={18} aria-hidden="true" />
          <span>
            Shipping availability and delivery estimates depend on the product, seller and destination.
          </span>
        </li>
        {deliveryOption && (
          <>
            <li className="product-delivery-item">
              <span className="product-delivery-label">Estimated delivery</span>
              <span className="product-delivery-value">{deliveryOption.deliveryTime}</span>
            </li>
            <li className="product-delivery-item">
              <span className="product-delivery-label">Available destinations</span>
              <span className="product-delivery-value">{deliveryOption.countries.join(', ')}</span>
            </li>
          </>
        )}
        <li className="product-delivery-item">
          <span>
            Shipping fees are calculated at checkout after the delivery address is provided.
          </span>
        </li>
      </ul>
      {deliveryOption && (
        <Link to={deliveryOption.route} className="product-delivery-link">
          Learn more about special delivery
        </Link>
      )}
    </section>
  )
}