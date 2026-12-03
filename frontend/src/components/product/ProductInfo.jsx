import { useCurrency } from '../../hooks/useCurrency'
import CurrencyNotice from '../common/CurrencyNotice'
import ProductSocialProof from './ProductSocialProof'
import { getCatalogAvailability, getCatalogPrice } from '../../data/catalogConfig'
import { useTranslation } from 'react-i18next'

export default function ProductInfo({ product, selectedVariants = {} }) {
  const { t } = useTranslation()
  const { formatPrice } = useCurrency()
  const productPrice = getCatalogPrice(product, selectedVariants)
  const availability = getCatalogAvailability(product)
  const category = product.categorySlug
    ? t(`shop.categories.${product.categorySlug}`, { defaultValue: product.category })
    : product.category
  const price = productPrice
    ? formatPrice(productPrice.amount, productPrice.currency)
    : null

  return (
    <header className="product-info">
      <span className="product-info-category">{category}</span>
      <h1 className="product-info-name">{product.name}</h1>
      <ProductSocialProof product={product} />
      <div className="product-info-pricing">
        <span className="product-info-price">
          {price?.text || t('product.priceUnavailable')}
        </span>
      </div>
      {productPrice && <CurrencyNotice sourceCurrency={productPrice.currency} />}
      <p className="product-info-availability">
        <span className="product-availability-dot" aria-hidden="true" />
        {availability?.status === 'in-stock'
          ? t('product.inStock')
          : availability?.status === 'out-of-stock'
            ? t('product.outOfStock')
            : t('product.availabilityUnconfirmed')}
      </p>
    </header>
  )
}
