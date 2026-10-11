import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { getBestSellers } from '../../data/products'
import ProductCard from '../product/ProductCard'
import ProductCurrencyNotices from '../common/ProductCurrencyNotices'

export default function BestSellers() {
  const products = getBestSellers(8)

  return (
    <section className="best-sellers" aria-labelledby="best-sellers-heading">
      <div className="container">
        <header className="best-sellers-header">
          <div className="best-sellers-header-content">
            <span className="best-sellers-eyebrow">EDITOR'S PICKS</span>
            <h2 id="best-sellers-heading" className="best-sellers-heading">
              Featured Finds
            </h2>
            <p className="best-sellers-supporting">
              A curated selection from the current catalog.
            </p>
          </div>
          <Link
            to="/shop?sort=featured"
            className="best-sellers-view-all"
            aria-label="View featured products"
          >
            View All
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </header>
        <ProductCurrencyNotices products={products} />
        <div className="best-sellers-grid" role="list">
          {products.map((product) => (
            <div key={product.id} className="best-sellers-grid-item" role="listitem">
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
