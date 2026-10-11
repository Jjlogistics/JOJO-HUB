import { MessageCircle } from 'lucide-react'

export default function ProductReviews({ product }) {
  return (
    <section className="product-section product-reviews" aria-labelledby="product-reviews-heading">
      <h2 id="product-reviews-heading" className="product-section-title">
        Customer reviews
      </h2>
      <div className="product-reviews-empty">
        <div className="product-reviews-empty-icon" aria-hidden="true">
          <MessageCircle size={32} />
        </div>
        <p className="product-reviews-empty-text">
          Verified customer reviews for {product.name} will appear here as the JOJO HUB community grows.
        </p>
      </div>
    </section>
  )
}