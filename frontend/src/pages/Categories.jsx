import SEO from '../components/seo/SEO'
import CategoryGrid from '../components/home/CategoryGrid'
import { categories } from '../data/categories'
import { products } from '../data/products'
import { pageMetadata } from '../config/site'

const categoriesWithProducts = categories.filter((category) =>
  products.some((product) => product.categorySlug === category.slug),
)

export default function Categories() {
  return (
    <main className="page-shell">
      <SEO
        title={pageMetadata.categories.title}
        description={pageMetadata.categories.description}
        canonical={pageMetadata.categories.canonical}
        robots={pageMetadata.categories.robots}
      />
      <section className="page-placeholder" aria-labelledby="categories-heading">
        <span className="page-eyebrow">Browse</span>
        <h1 id="categories-heading">Shop by category</h1>
        <p>Explore the collections currently represented in our catalog.</p>
        <CategoryGrid categories={categoriesWithProducts} />
      </section>
    </main>
  )
}
