import { Link } from 'react-router-dom'
import { ArrowRight, Package } from 'lucide-react'
import { getFeaturedProducts, useCatalogSnapshot } from '../../data/products'
import ProductCard from '../product/ProductCard'
import ProductCurrencyNotices from '../common/ProductCurrencyNotices'
import { useTranslation } from 'react-i18next'

// Editorial "Featured Finds" section. These products are selected by an
// editor (isFeatured); they are not a best-seller or sales-performance
// claim. Actual best sellers stay unavailable until verified sales data
// exists (see getBestSellers in data/products.js).
export default function FeaturedProducts() {
  const { t } = useTranslation()
  const { status, message } = useCatalogSnapshot()
  const featuredProducts = getFeaturedProducts(8)

  if (status === 'error') {
    return (
      <section className="best-sellers" aria-labelledby="best-sellers-heading">
        <div className="container">
          <header className="best-sellers-header">
            <div className="best-sellers-header-content">
              <span className="best-sellers-eyebrow">
                {t('home.bestSellersEyebrow')}
              </span>
              <h2 id="best-sellers-heading" className="best-sellers-heading">
                {t('home.bestSellersTitle')}
              </h2>
              <p className="best-sellers-supporting">
                {t('home.bestSellersText')}
              </p>
            </div>
            <Link
              to="/shop"
              className="best-sellers-view-all"
              aria-label={t('home.bestSellersViewAll')}
            >
              {t('home.bestSellersViewAll')}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </header>
          <div className="home-empty-state" role="status">
            <div className="home-empty-state-icon" aria-hidden="true">
              <Package size={48} />
            </div>
            <h3>{t('home.productsErrorTitle')}</h3>
            <p>{message || t('home.productsErrorText')}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              {t('common.tryAgain')}
            </button>
          </div>
        </div>
      </section>
    )
  }

  if (featuredProducts.length === 0) {
    return (
      <section className="best-sellers" aria-labelledby="best-sellers-heading">
        <div className="container">
          <header className="best-sellers-header">
            <div className="best-sellers-header-content">
              <span className="best-sellers-eyebrow">
                {t('home.bestSellersEyebrow')}
              </span>
              <h2 id="best-sellers-heading" className="best-sellers-heading">
                {t('home.bestSellersTitle')}
              </h2>
              <p className="best-sellers-supporting">
                {t('home.bestSellersText')}
              </p>
            </div>
            <Link
              to="/shop"
              className="best-sellers-view-all"
              aria-label={t('home.bestSellersViewAll')}
            >
              {t('home.bestSellersViewAll')}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </header>
          <div className="home-empty-state" role="status">
            <div className="home-empty-state-icon" aria-hidden="true">
              <Package size={48} />
            </div>
            <h3>{t('home.productsEmptyTitle')}</h3>
            <p>{t('home.productsEmptyText')}</p>
            <Link to="/shop" className="btn btn-primary">{t('home.shopNow')}</Link>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="best-sellers" aria-labelledby="best-sellers-heading">
      <div className="container">
        <header className="best-sellers-header">
          <div className="best-sellers-header-content">
            <span className="best-sellers-eyebrow">
              {t('home.bestSellersEyebrow')}
            </span>
            <h2 id="best-sellers-heading" className="best-sellers-heading">
              {t('home.bestSellersTitle')}
            </h2>
            <p className="best-sellers-supporting">
              {t('home.bestSellersText')}
            </p>
          </div>
          <Link
            to="/shop?sort=featured"
            className="best-sellers-view-all"
            aria-label={t('home.bestSellersViewAll')}
          >
            {t('home.bestSellersViewAll')}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </header>
        <ProductCurrencyNotices products={featuredProducts} />
        <div className="best-sellers-grid" role="list">
          {featuredProducts.map((product) => (
            <div key={product.id} className="best-sellers-grid-item" role="listitem">
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}