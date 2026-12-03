import { categories as staticCategories } from '../../data/categories'
import { useCatalogSnapshot } from '../../data/products'
import CategoryGrid from './CategoryGrid'
import { useTranslation } from 'react-i18next'

export default function FeaturedCategories() {
  const { t } = useTranslation()
  const catalog = useCatalogSnapshot()
  const products = catalog.products
  const categories = catalog.source === 'mongo-api' ? catalog.categories : staticCategories
  const filteredCategories = categories.filter((category) =>
    products.some((product) => product.categorySlug === category.slug),
  )
  return (
    <section className="featured-categories" aria-labelledby="featured-categories-heading">
      <div className="container">
        <header className="featured-categories-header">
          <span className="featured-categories-eyebrow">{t('home.categoriesEyebrow')}</span>
          <h2 id="featured-categories-heading" className="featured-categories-heading">
            {t('home.categoriesTitle')}
          </h2>
          <p className="featured-categories-supporting">
            {t('home.categoriesText')}
          </p>
        </header>
        <CategoryGrid categories={filteredCategories} products={products} />
      </div>
    </section>
  )
}
