import { Link } from 'react-router-dom'
import { ShoppingBag } from 'lucide-react'

export default function CartEmptyState() {
  return (
    <section className="cart-empty" aria-labelledby="cart-empty-heading">
      <div className="cart-empty-icon" aria-hidden="true">
        <ShoppingBag size={36} />
      </div>
      <h2 id="cart-empty-heading" className="cart-empty-title">
        Your Cart Is Empty
      </h2>
      <p className="cart-empty-description">
        You haven't added anything to your cart yet.
      </p>
      <Link to="/shop" className="btn btn-primary">
        Start Shopping
      </Link>
    </section>
  )
}