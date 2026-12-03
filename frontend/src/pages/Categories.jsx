import { useTranslation } from 'react-i18next'
import SEO from '../components/seo/SEO'
import CategoryGrid from '../components/home/CategoryGrid'
import { useCatalogSnapshot } from '../data/products'
import { categories as staticCategories } from '../data/categories'
import { pageMetadata } from '../config/site'

export default function Categories() {
  const { t } = useTranslation()
  const catalog = useCatalogSnapshot()

  // Use the catalog's own category list when it ships one (mongo-api); otherwise
  // fall back to the static catalogue so categories are never silently empty.
  const categories =
    catalog.categories && catalog.categories.length > 0
      ? catalog.categories
      : staticCategories
  const catalogProducts = catalog.products || []

  const categoriesWithProducts = categories.filter((category) =>
    catalogProducts.some((product) => product.categorySlug === category.slug),
  )

  return (
    <div className="page-shell">
      <SEO
        title={pageMetadata.categories.title}
        description={pageMetadata.categories.description}
        canonical={pageMetadata.categories.canonical}
        robots={pageMetadata.categories.robots}
      />
      <section className="page-placeholder" aria-labelledby="categories-heading">
        <span className="page-eyebrow">{t('customer.browse')}</span>
        <h1 id="categories-heading">{t('customer.categories')}</h1>
        <p>{t('customer.categoryIntro')}</p>
        <CategoryGrid categories={categoriesWithProducts} products={catalogProducts} />
      </section>
    </div>
  )
}