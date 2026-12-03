import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import SEO from '../components/seo/SEO'

export default function NotFound() {
  const { t } = useTranslation()
  return (
    <div className="not-found-page">
      <SEO
        title={t('notFound.title')}
        description={t('notFound.description')}
        canonical="/not-found"
        noindex
      />
      <div className="container">
        <div className="not-found-card">
          <div className="not-found-icon" aria-hidden="true">
            <Compass size={40} />
          </div>
          <h1 className="not-found-title">{t('notFound.heading')}</h1>
          <p className="not-found-description">{t('notFound.body')}</p>
          <div className="not-found-actions">
            <Link to="/" className="btn btn-primary">
              {t('notFound.backToHome')}
            </Link>
            <Link to="/shop" className="btn btn-secondary">
              {t('notFound.browseShop')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}