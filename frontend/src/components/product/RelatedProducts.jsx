import ProductCard from './ProductCard'

export default function RelatedProducts({ products }) {
  if (!products || products.length === 0) return null

  return (
    <section className="product-related" aria-labelledby="related-products-heading">
      <h2 id="related-products-heading" className="product-section-title">
        Related products
      </h2>
      <ul className="product-grid" role="list">
        {products.map((product) => (
          <li key={product.id} className="product-grid-item">
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  )
}