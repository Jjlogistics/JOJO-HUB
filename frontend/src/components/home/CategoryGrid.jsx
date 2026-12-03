import CategoryCard from './CategoryCard'

export default function CategoryGrid({ categories, products = [] }) {
  return (
    <ul className="category-grid" role="list">
      {categories.map((category) => {
        const categoryProducts = products.filter(
          (product) => product.categorySlug === category.slug,
        )
        return (
          <li key={category.id} className="category-grid-item">
            <CategoryCard category={category} categoryProducts={categoryProducts} />
          </li>
        )
      })}
    </ul>
  )
}