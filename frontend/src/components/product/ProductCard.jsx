import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import ProductImage from '../common/ProductImage'
import { useWishlist } from '../../hooks/useAppState'
import { useCurrency } from '../../hooks/useCurrency'
import { getCatalogPrice } from '../../data/catalogConfig'

export default function ProductCard({ product }) {
  const { isWishlisted, toggleWishlist } = useWishlist()
  const { formatPrice } = useCurrency()
  const wishlisted = isWishlisted(product.id)

  function handleWishlistClick() {
    toggleWishlist(product.id)
  }

  const price = getCatalogPrice(product)
  const priceDisplay = price
    ? formatPrice(price.amount, price.currency).text
    : 'Price unavailable'

  const productUrl = `/product/${product.slug}`

  return (
    <article className="product-card">
      <Link to={productUrl} className="product-card-link" aria-label={`View ${product.name}`}>
        <div className="product-card-media">
          <ProductImage
            src={product.image}
            alt={`${product.name} - ${product.category}`}
          />
        </div>
        <div className="product-card-content">
          <div className="product-card-meta">
            <span className="product-category">{product.category}</span>
          </div>
          <h3 className="product-name">{product.name}</h3>
          <div className="product-price-group">
            <span className="product-price">{priceDisplay}</span>
          </div>
        </div>
      </Link>
      <button
        type="button"
        className={`product-wishlist ${wishlisted ? 'active' : ''}`}
        onClick={handleWishlistClick}
        aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
        aria-pressed={wishlisted}
      >
        <Heart size={18} className="wishlist-icon" aria-hidden="true" />
      </button>
    </article>
  )
}
