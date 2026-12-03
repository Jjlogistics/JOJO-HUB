import ProductCard from './ProductCard'
import { useTranslation } from 'react-i18next'

export default function RelatedProducts({ products }) {
  const { t } = useTranslation()
  if (!products || products.length === 0) return null

  return (
    <section className="product-related" aria-labelledby="related-products-heading">
      <h2 id="related-products-heading" className="product-section-title">
        {t('product.relatedProducts')}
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