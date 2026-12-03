import { MessageCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function ProductReviews({ product }) {
  const { t } = useTranslation()
  return (
    <section className="product-section product-reviews" aria-labelledby="product-reviews-heading">
      <h2 id="product-reviews-heading" className="product-section-title">
        {t('product.customerReviews')}
      </h2>
      <div className="product-reviews-empty">
        <div className="product-reviews-empty-icon" aria-hidden="true">
          <MessageCircle size={32} />
        </div>
        <p className="product-reviews-empty-text">
          {t('product.reviewPlaceholder', { name: product.name })}
        </p>
      </div>
    </section>
  )
}