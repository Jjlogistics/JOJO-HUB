import { Link } from 'react-router-dom'
import { ArrowRight, Image, Heart, Edit2 } from 'lucide-react'
import { getPersonalizedProducts } from '../../data/products'
import ProductCard from '../product/ProductCard'

export default function PersonalizedProducts() {
  const products = getPersonalizedProducts(4)

  return (
    <section className="personalized-products" aria-labelledby="personalized-products-heading">
      <div className="container">
        <header className="personalized-products-header">
          <div className="personalized-products-header-content">
            <span className="personalized-products-eyebrow">MAKE IT PERSONAL</span>
            <h2 id="personalized-products-heading" className="personalized-products-heading">
              Gifts That Feel Like Yours
            </h2>
            <p className="personalized-products-supporting">
              Add a personal touch to thoughtful gifts with selected products you can customize with photos, names, or meaningful messages.
            </p>
            <div className="personalized-products-features">
              <span className="personalized-feature" aria-label="Photo personalization">
                <Image size={14} aria-hidden="true" />
                Photos
              </span>
              <span className="personalized-feature" aria-label="Name personalization">
                <Edit2 size={14} aria-hidden="true" />
                Names
              </span>
              <span className="personalized-feature" aria-label="Message personalization">
                <Heart size={14} aria-hidden="true" />
                Messages
              </span>
            </div>
          </div>
          <Link
            to="/shop?category=mug"
            className="personalized-products-cta"
            aria-label="Explore personalized gifts"
          >
            Explore Personalized Gifts
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </header>
        <div className="personalized-products-grid" role="list">
          {products.map((product) => (
            <div key={product.id} className="personalized-products-grid-item" role="listitem">
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}