import { Link } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'

export function ReviewCard({ review }) {
  const { text, author, rating, date, productName, verifiedPurchase, authorPhoto } = review
  return (
    <article className="review-card">
      <header className="review-card-header">
        <div className="review-card-author">
          {authorPhoto && (
            <img
              src={authorPhoto}
              alt=""
              className="review-card-avatar"
              aria-hidden="true"
            />
          )}
          <div className="review-card-author-info">
            <h3 className="review-card-author-name">{author}</h3>
            <time className="review-card-date" dateTime={date}>
              {new Date(date).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </time>
          </div>
        </div>
        {verifiedPurchase && (
          <span className="review-card-verified" aria-label="Verified purchase">
            Verified Purchase
          </span>
        )}
      </header>
      <div className="review-card-rating" aria-label={`${rating} out of 5 stars`}>
        {[...Array(5)].map((_, i) => (
          <span
            key={i}
            className={`review-card-star ${i < rating ? 'filled' : ''}`}
            aria-hidden="true"
          >
            ★
          </span>
        ))}
      </div>
      <p className="review-card-text">{text}</p>
      <footer className="review-card-footer">
        <span className="review-card-product">Reviewed: {productName}</span>
      </footer>
    </article>
  )
}

export default function CustomerReviews() {
  return (
    <section className="customer-reviews" aria-labelledby="customer-reviews-heading">
      <div className="container">
        <header className="customer-reviews-header">
          <span className="customer-reviews-eyebrow">CUSTOMER REVIEWS</span>
          <h2 id="customer-reviews-heading" className="customer-reviews-heading">
            What Customers Have to Say
          </h2>
          <p className="customer-reviews-supporting">
            Real experiences from JOJO HUB customers will appear here as the community grows.
          </p>
        </header>
        <div className="customer-reviews-content">
          <div className="customer-reviews-empty-state">
            <div className="customer-reviews-empty-icon" aria-hidden="true">
              <MessageCircle size={48} />
            </div>
            <h3 className="customer-reviews-empty-title">
              Your experience could be featured here.
            </h3>
            <p className="customer-reviews-empty-description">
              After purchasing from JOJO HUB, eligible customers will be able to share their experience and help others shop with confidence.
            </p>
            <Link to="/shop" className="customer-reviews-cta">
              Explore the Shop
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}