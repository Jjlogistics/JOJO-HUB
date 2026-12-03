import { useTranslation } from 'react-i18next'

export default function ProductDescription({ product }) {
  const { t } = useTranslation()
  const hasDescription = Boolean(product.description)
  const isPersonalizable = Boolean(product.personalization?.enabled)

  if (!hasDescription && !isPersonalizable) return null

  return (
    <section className="product-section product-description" aria-labelledby="product-description-heading">
      <h2 id="product-description-heading" className="product-section-title">
        {t('product.descriptionHeading')}
      </h2>
      {hasDescription && <p className="product-description-text">{product.description}</p>}
      {isPersonalizable && (
        <p className="product-description-note">
          {t('product.personalizationNote')}
        </p>
      )}
    </section>
  )
}