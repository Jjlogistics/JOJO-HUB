import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

export default function FinalCTA() {
  return (
    <section className="final-cta" aria-labelledby="final-cta-heading">
      <div className="container">
        <header className="final-cta-header">
          <span className="final-cta-eyebrow">READY TO DISCOVER?</span>
          <h2 id="final-cta-heading" className="final-cta-heading">
            Find Something Special Today.
          </h2>
          <p className="final-cta-supporting">
            Explore thoughtful gifts, personalized products, fashion, accessories and more from JOJO HUB.
          </p>
        </header>
        <nav className="final-cta-actions" aria-label="Final shopping actions">
          <Link to="/shop" className="final-cta-primary">
            Shop Now
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link to="/categories" className="final-cta-secondary">
            Explore Categories
          </Link>
        </nav>
      </div>
    </section>
  )
}