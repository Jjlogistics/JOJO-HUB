import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

export default function CategoryCard({ category }) {
  const categorySlug = category.slug
  const categoryName = category.name

  const visualAlt = `${categoryName} gifts`

  return (
    <article className="category-card">
      <Link
        to={`/shop?category=${categorySlug}`}
        className="category-card-link"
        aria-label={`Shop ${categoryName}`}
      >
        <div className="category-card-media" role="img" aria-label={visualAlt}>
          <div className={`category-placeholder category-placeholder--${categorySlug}`} aria-hidden="true" />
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