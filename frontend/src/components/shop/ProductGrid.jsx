import ProductCard from '../product/ProductCard'
import { useTranslation } from 'react-i18next'

export default function ProductGrid({ products, hasMore, onLoadMore, addToCart }) {
  const { t } = useTranslation()
  return (
    <div className="product-grid-wrapper">
      <ul className="product-grid" role="list">
        {products.map((product) => (
          <li key={product.id} className="product-grid-item">
            <ProductCard product={product} addToCart={addToCart} />
          </li>
        ))}
      </ul>
      {hasMore && (
        <div className="product-grid-load-more">
          <button type="button" className="btn btn-primary" onClick={onLoadMore}>
            {t('shop.loadMore')}
          </button>
        </div>
      )}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {products.length} {t('shop.productsShown', 'products shown')}
      </div>
    </div>
  )
}
