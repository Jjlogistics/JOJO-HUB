import ProductCard from '../product/ProductCard'

export default function ProductGrid({ products, hasMore, onLoadMore }) {
  return (
    <div className="product-grid-wrapper">
      <ul className="product-grid" role="list">
        {products.map((product) => (
          <li key={product.id} className="product-grid-item">
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
      {hasMore && (
        <div className="product-grid-load-more">
          <button type="button" className="btn btn-primary" onClick={onLoadMore}>
            Load More
          </button>
        </div>
      )}
    </div>
  )
}