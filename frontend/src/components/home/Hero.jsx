import { Link } from 'react-router-dom'
import { Truck, Gift, Shield } from 'lucide-react'
import HeroMedia from './HeroMedia'
import { useTranslation } from 'react-i18next'

export default function Hero() {
  const { t } = useTranslation()
  return (
    <section className="hero" aria-labelledby="hero-headline">
      <div className="hero-container">
        <div className="hero-content">
          <span className="hero-eyebrow">{t('home.heroEyebrow')}</span>
          <h1 id="hero-headline" className="hero-headline">
            {t('home.heroTitle')}
          </h1>
          <p className="hero-supporting">
            {t('home.heroText')}
          </p>
          <div className="hero-cta-group">
            <Link to="/shop" className="btn btn-primary btn-lg hero-cta-primary">
              {t('home.shopNow')}
            </Link>
            <Link to="/categories" className="btn btn-secondary btn-lg hero-cta-secondary">
              {t('home.exploreCategories')}
            </Link>
          </div>
          <div className="hero-trust" role="status" aria-label={t('home.trustIndicators')}>
            <span className="hero-trust-item">
              <span className="hero-trust-icon" aria-hidden="true">
                <Truck size={20} />
              </span>
              <span>{t('home.shippingWorldwide')}</span>
            </span>
            <span className="hero-trust-item">
              <span className="hero-trust-icon" aria-hidden="true">
                <Gift size={20} />
              </span>
              <span>{t('home.personalizedGifts')}</span>
            </span>
            <span className="hero-trust-item">
              <span className="hero-trust-icon" aria-hidden="true">
                <Shield size={20} />
              </span>
              <span>{t('home.secureCheckout')}</span>
            </span>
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
