import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { products } from '../../data/products'
import ProductCard from '../product/ProductCard'

export default function NewArrivals() {
  const visibleProducts = products.slice(0, 8)

  return (
    <section className="new-arrivals" aria-labelledby="new-arrivals-heading">
      <div className="container">
        <header className="new-arrivals-header">
          <div className="new-arrivals-header-content">
            <span className="new-arrivals-eyebrow">CURRENT CATALOG</span>
            <h2 id="new-arrivals-heading" className="new-arrivals-heading">
              More to Explore
            </h2>
            <p className="new-arrivals-supporting">
              Browse more products from the current catalog.
            </p>
          </div>
          <Link
            to="/shop"
            className="new-arrivals-view-all"
            aria-label="Browse all products"
          >
            View All
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </header>
        <div className="new-arrivals-grid" role="list">
          {visibleProducts.map((product) => (
            <div key={product.id} className="new-arrivals-grid-item" role="listitem">
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
