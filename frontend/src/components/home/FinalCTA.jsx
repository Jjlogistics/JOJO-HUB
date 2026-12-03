import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function FinalCTA() {
  const { t } = useTranslation()
  return (
    <section className="final-cta" aria-labelledby="final-cta-heading">
      <div className="container">
        <header className="final-cta-header">
          <span className="final-cta-eyebrow">{t('home.finalCtaEyebrow')}</span>
          <h2 id="final-cta-heading" className="final-cta-heading">
            {t('home.finalCtaTitle')}
          </h2>
          <p className="final-cta-supporting">
            {t('home.finalCtaText')}
          </p>
        </header>
        <nav className="final-cta-actions" aria-label="Final shopping actions">
          <Link to="/shop" className="final-cta-primary">
            {t('home.finalCtaShopNow')}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link to="/categories" className="final-cta-secondary">
            {t('home.finalCtaExploreCategories')}
          </Link>
        </nav>
      </div>
    </section>
  )
}