import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useCatalogSnapshot } from '../../data/products'
import ProductCard from '../product/ProductCard'

export default function NewArrivals() {
  const { t } = useTranslation()
  const { products } = useCatalogSnapshot()
  const visibleProducts = (products || []).slice(0, 8)

  return (
    <section className="new-arrivals" aria-labelledby="new-arrivals-heading">
      <div className="container">
        <header className="new-arrivals-header">
          <div className="new-arrivals-header-content">
            <span className="new-arrivals-eyebrow">{t('home.newArrivalsEyebrow')}</span>
            <h2 id="new-arrivals-heading" className="new-arrivals-heading">
              {t('home.newArrivalsTitle')}
            </h2>
            <p className="new-arrivals-supporting">
              {t('home.newArrivalsText')}
            </p>
          </div>
          <Link
            to="/shop"
            className="new-arrivals-view-all"
            aria-label={t('home.newArrivalsViewAll')}
          >
            {t('common.viewAll', { defaultValue: 'View all' })}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </header>
        {visibleProducts.length > 0 ? (
          <div className="new-arrivals-grid" role="list">
            {visibleProducts.map((product) => (
              <div key={product.id} className="new-arrivals-grid-item" role="listitem">
                <ProductCard product={product} />
              </div>
            ))}
          </div>
        ) : (
          <div className="home-empty-state" role="status">
            <h3>{t('home.productsEmptyTitle')}</h3>
            <p>{t('home.productsEmptyText')}</p>
            <Link to="/shop" className="btn btn-primary">{t('home.shopNow')}</Link>
          </div>
        )}
      </div>
    </section>
  )
}
