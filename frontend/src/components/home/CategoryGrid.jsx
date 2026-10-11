import CategoryCard from './CategoryCard'

export default function CategoryGrid({ categories }) {
  return (
    <ul className="category-grid" role="list">
      {categories.map((category) => (
        <li key={category.id} className="category-grid-item">
          <CategoryCard category={category} />
        </li>
      ))}
    </ul>
  )
}