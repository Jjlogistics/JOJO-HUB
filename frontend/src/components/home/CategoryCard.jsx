import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import ProductImage from '../common/ProductImage'

export default function CategoryCard({ category, categoryProducts = [] }) {
  const { t } = useTranslation()
  const categorySlug = category.slug
  const categoryName = t(`home.${categorySlug.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())}`)

  const visualAlt = `${categoryName} ${t('home.gifts')}`

  // Find first product with an image in this category
  const productWithImage = categoryProducts.find((p) => p.image)

  return (
    <article className="category-card">
      <Link
        to={`/shop?category=${categorySlug}`}
        className="category-card-link"
        aria-label={t('home.shopCategory', { category: categoryName })}
      >
        <div className="category-card-media" role="img" aria-label={visualAlt}>
          {productWithImage?.image ? (
            <ProductImage
              src={productWithImage.image}
              alt={visualAlt}
              className="category-card-image"
            />
          ) : (
            <div className={`category-placeholder category-placeholder--${categorySlug}`} aria-hidden="true" />
          )}
        </div>
        <div className="category-card-content">
          <h3 className="category-card-name">{categoryName}</h3>
          <span className="category-card-arrow" aria-hidden="true">
            <ArrowRight size={16} />
          </span>
        </div>
      </Link>
    </article>
  )
}