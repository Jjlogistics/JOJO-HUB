import { Link } from 'react-router-dom'
import HeroMedia from './HeroMedia'

export default function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-headline">
      <div className="hero-container">
        <div className="hero-content">
          <span className="hero-eyebrow">Discover Something Special</span>
          <h1 id="hero-headline" className="hero-headline">
            Everything You Love, All in One Place.
          </h1>
          <p className="hero-supporting">
            Discover fashion, accessories, personalized gifts and thoughtful surprises—all in one convenient marketplace.
          </p>
          <div className="hero-cta-group">
            <Link to="/shop" className="btn btn-primary btn-lg hero-cta-primary">
              Shop Now
            </Link>
            <Link to="/categories" className="btn btn-secondary btn-lg hero-cta-secondary">
              Explore Categories
            </Link>
          </div>
        </div>
        <div className="hero-visual">
          <HeroMedia />
        </div>
      </div>
      <div className="hero-accent-line" aria-hidden="true" />
    </section>
  )
}
