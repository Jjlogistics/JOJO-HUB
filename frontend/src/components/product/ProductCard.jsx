import { Link } from 'react-router-dom'
import { Heart, ShoppingBag } from 'lucide-react'
import ProductImage from '../common/ProductImage'
import { useWishlist } from '../../hooks/useAppState'
import { useCurrency } from '../../hooks/useCurrency'
import { getCatalogAvailability, getCatalogPrice } from '../../data/catalogConfig'
import { useTranslation } from 'react-i18next'

export default function ProductCard({ product, addToCart }) {
  const { t } = useTranslation()
  const { isWishlisted, toggleWishlist } = useWishlist()
  const { formatPrice } = useCurrency()
  const wishlisted = isWishlisted(product.id)

  const handleAddToCart = () => {
    if (!addToCart) return
    addToCart({
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      image: product.image,
      quantity: 1,
      selectedVariants: {},
      personalization: {},
    })
  }

  function handleWishlistClick() {
    toggleWishlist(product.id)
  }

  const price = getCatalogPrice(product)
  const availability = getCatalogAvailability(product)
  const isOutOfStock = availability?.status === 'out-of-stock'
  const canAdd = Boolean(price && addToCart && !isOutOfStock)
  const priceDisplay = price
    ? formatPrice(price.amount, price.currency).text
    : t('shop.priceUnavailable')

  const categoryLabel = product.categorySlug
    ? t(`shop.categories.${product.categorySlug}`, { defaultValue: product.category })
    : product.category

  const variantCount = (product.variants || []).length
  const productUrl = `/product/${product.slug}`

  return (
    <article className="product-card">
      <Link to={productUrl} className="product-card-link">
        <div className="product-card-media">
          <ProductImage
            src={product.image}
            alt={`${product.name} - ${categoryLabel}`}
          />
          {variantCount > 0 && (
            <span className="product-card-variant-count" aria-hidden="true">
              {variantCount}
            </span>
          )}
        </div>
        <div className="product-card-content">
          <div className="product-card-meta">
            <span className="product-category">{categoryLabel}</span>
            {isOutOfStock && (
              <span className="product-card-unavailable" role="status">Unavailable</span>
            )}
          </div>
          <h3 className="product-name">
            {product.name}
            {/* Announced as part of the link name without replacing the visible
                text, so the accessible name still starts with the product name. */}
            <span className="sr-only">{t('shop.viewProduct', { name: product.name })}</span>
          </h3>
          <div className="product-price-group">
            <span className="product-price">{priceDisplay}</span>
          </div>
        </div>
      </Link>
      <button
        type="button"
        className={`product-wishlist ${wishlisted ? 'active' : ''}`}
        onClick={handleWishlistClick}
        aria-label={wishlisted
          ? t('shop.removeWishlist', { name: product.name })
          : t('shop.addWishlist', { name: product.name })}
        aria-pressed={wishlisted}
      >
        <Heart size={18} className="wishlist-icon" aria-hidden="true" />
      </button>
      {canAdd && (
        <button
          type="button"
          className="product-card-add-to-cart"
          onClick={handleAddToCart}
          aria-label={t('shop.addToCart', { name: product.name })}
          disabled={isOutOfStock}
        >
          <ShoppingBag size={16} aria-hidden="true" />
          <span>{t('shop.addToCartShort')}</span>
        </button>
      )}
    </article>
  )
}
