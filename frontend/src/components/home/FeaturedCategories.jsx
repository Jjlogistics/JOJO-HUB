import { categories } from '../../data/categories'
import { products } from '../../data/products'
import CategoryGrid from './CategoryGrid'

export default function FeaturedCategories() {
  return (
    <section className="featured-categories" aria-labelledby="featured-categories-heading">
      <div className="container">
        <header className="featured-categories-header">
          <span className="featured-categories-eyebrow">SHOP BY CATEGORY</span>
          <h2 id="featured-categories-heading" className="featured-categories-heading">
            Explore Something Special
          </h2>
          <p className="featured-categories-supporting">
            Browse our collections and discover gifts, fashion, accessories, personalized products and more.
          </p>
        </header>
        <CategoryGrid
          categories={categories.filter((category) =>
            products.some((product) => product.categorySlug === category.slug),
          )}
        />
      </div>
    </section>
  )
}
