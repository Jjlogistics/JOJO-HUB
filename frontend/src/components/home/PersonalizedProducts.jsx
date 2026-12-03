import { Link } from 'react-router-dom'
import { ArrowRight, Image, Heart, Edit2, Package } from 'lucide-react'
import { getPersonalizedProducts, useCatalogSnapshot } from '../../data/products'
import ProductCard from '../product/ProductCard'
import { useTranslation } from 'react-i18next'

export default function PersonalizedProducts() {
  const { t } = useTranslation()
  const { status, message } = useCatalogSnapshot()
  const personalizedProducts = getPersonalizedProducts(4)

  if (status === 'error') {
    return (
      <section className="personalized-products" aria-labelledby="personalized-products-heading">
        <div className="container">
          <header className="personalized-products-header">
            <div className="personalized-products-header-content">
              <span className="personalized-products-eyebrow">
                {t('home.personalizedEyebrow')}
              </span>
              <h2 id="personalized-products-heading" className="personalized-products-heading">
                {t('home.personalizedTitle')}
              </h2>
              <p className="personalized-products-supporting">
                {t('home.personalizedText')}
              </p>
              <div className="personalized-products-features">
                <span className="personalized-feature" aria-label={t('home.personalizedFeaturePhotos')}>
                  <Image size={14} aria-hidden="true" />
                  {t('home.personalizedFeaturePhotos')}
                </span>
                <span className="personalized-feature" aria-label={t('home.personalizedFeatureNames')}>
                  <Edit2 size={14} aria-hidden="true" />
                  {t('home.personalizedFeatureNames')}
                </span>
                <span className="personalized-feature" aria-label={t('home.personalizedFeatureMessages')}>
                  <Heart size={14} aria-hidden="true" />
                  {t('home.personalizedFeatureMessages')}
                </span>
              </div>
            </div>
            <Link
              to="/shop?category=mug"
              className="personalized-products-cta"
              aria-label={t('home.personalizedCta')}
            >
              {t('home.personalizedCta')}
              <ArrowRight size={18} aria-hidden="true" />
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

  if (personalizedProducts.length === 0) {
    return (
      <section className="personalized-products" aria-labelledby="personalized-products-heading">
        <div className="container">
          <header className="personalized-products-header">
            <div className="personalized-products-header-content">
              <span className="personalized-products-eyebrow">
                {t('home.personalizedEyebrow')}
              </span>
              <h2 id="personalized-products-heading" className="personalized-products-heading">
                {t('home.personalizedTitle')}
              </h2>
              <p className="personalized-products-supporting">
                {t('home.personalizedText')}
              </p>
              <div className="personalized-products-features">
                <span className="personalized-feature" aria-label={t('home.personalizedFeaturePhotos')}>
                  <Image size={14} aria-hidden="true" />
                  {t('home.personalizedFeaturePhotos')}
                </span>
                <span className="personalized-feature" aria-label={t('home.personalizedFeatureNames')}>
                  <Edit2 size={14} aria-hidden="true" />
                  {t('home.personalizedFeatureNames')}
                </span>
                <span className="personalized-feature" aria-label={t('home.personalizedFeatureMessages')}>
                  <Heart size={14} aria-hidden="true" />
                  {t('home.personalizedFeatureMessages')}
                </span>
              </div>
            </div>
            <Link
              to="/shop?category=mug"
              className="personalized-products-cta"
              aria-label={t('home.personalizedCta')}
            >
              {t('home.personalizedCta')}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </header>
          <div className="home-empty-state" role="status">
            <div className="home-empty-state-icon" aria-hidden="true">
              <Package size={48} />
            </div>
            <h3>{t('home.personalizedEmptyTitle')}</h3>
            <p>{t('home.personalizedEmptyText')}</p>
            <Link to="/shop" className="btn btn-primary">{t('home.shopNow')}</Link>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="personalized-products" aria-labelledby="personalized-products-heading">
      <div className="container">
        <header className="personalized-products-header">
          <div className="personalized-products-header-content">
            <span className="personalized-products-eyebrow">
              {t('home.personalizedEyebrow')}
            </span>
            <h2 id="personalized-products-heading" className="personalized-products-heading">
              {t('home.personalizedTitle')}
            </h2>
            <p className="personalized-products-supporting">
              {t('home.personalizedText')}
            </p>
            <div className="personalized-products-features">
              <span className="personalized-feature" aria-label={t('home.personalizedFeaturePhotos')}>
                <Image size={14} aria-hidden="true" />
                {t('home.personalizedFeaturePhotos')}
              </span>
              <span className="personalized-feature" aria-label={t('home.personalizedFeatureNames')}>
                <Edit2 size={14} aria-hidden="true" />
                {t('home.personalizedFeatureNames')}
              </span>
              <span className="personalized-feature" aria-label={t('home.personalizedFeatureMessages')}>
                <Heart size={14} aria-hidden="true" />
                {t('home.personalizedFeatureMessages')}
              </span>
            </div>
          </div>
          <Link
            to="/shop?category=mug"
            className="personalized-products-cta"
            aria-label={t('home.personalizedCta')}
          >
            {t('home.personalizedCta')}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </header>
        <div className="personalized-products-grid" role="list">
          {personalizedProducts.map((product) => (
            <div key={product.id} className="personalized-products-grid-item" role="listitem">
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}