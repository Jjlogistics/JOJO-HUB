import { useCurrency } from '../../hooks/useCurrency'
import CurrencyNotice from '../common/CurrencyNotice'
import ProductSocialProof from './ProductSocialProof'
import { getCatalogAvailability, getCatalogPrice } from '../../data/catalogConfig'

export default function ProductInfo({ product, selectedVariants = {} }) {
  const { formatPrice } = useCurrency()
  const productPrice = getCatalogPrice(product, selectedVariants)
  const availability = getCatalogAvailability(product)
  const price = productPrice
    ? formatPrice(productPrice.amount, productPrice.currency)
    : null

  return (
    <header className="product-info">
      <span className="product-info-category">{product.category}</span>
      <h1 className="product-info-name">{product.name}</h1>
      <ProductSocialProof product={product} />
      <div className="product-info-pricing">
        <span className="product-info-price">
          {price?.text || 'Price unavailable'}
        </span>
      </div>
      {productPrice && <CurrencyNotice sourceCurrency={productPrice.currency} />}
      <p className="product-info-availability">
        <span className="product-availability-dot" aria-hidden="true" />
        {availability?.status === 'in-stock'
          ? 'In stock'
          : availability?.status === 'out-of-stock'
            ? 'Out of stock'
            : 'Availability not confirmed'}
      </p>
    </header>
  )
}
