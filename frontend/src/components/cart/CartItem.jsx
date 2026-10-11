import { memo } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Trash2, Truck } from 'lucide-react'
import ProductImage from '../common/ProductImage'
import CartItemQuantity from './CartItemQuantity'
import {
  formatPersonalizationLabel,
  formatPersonalizationValue,
} from '../../utils/formatters'
import { useCurrency } from '../../hooks/useCurrency'
import { resolveCartLinePrice } from '../../utils/cartPricing'
import { getProductBySlug } from '../../data/products'
import { getSpecialDeliveryOptionBySlug } from '../../data/specialDelivery'

function CartItem({
  item,
  wishlisted,
  onQuantityChange,
  onRemove,
  onSaveToWishlist,
}) {
  const { formatPrice } = useCurrency()
  const variants = Object.entries(item.selectedVariants || {})
  const personalization = Object.entries(item.personalization || {})
  // Price from the trusted catalog, not the stored line.
  const { price: unitPrice, currency } = resolveCartLinePrice(item)
  const itemTotal = unitPrice * item.quantity
  const unitPriceDisplay = unitPrice === null
    ? { text: 'Price unavailable' }
    : formatPrice(unitPrice, currency)
  const itemTotalDisplay = unitPrice === null
    ? { text: 'Price unavailable' }
    : formatPrice(itemTotal, currency)
  const product = getProductBySlug(item.productSlug)
  const deliveryOption = product?.specialDeliveryType
    ? getSpecialDeliveryOptionBySlug(product.specialDeliveryType)
    : null

  return (
    <article className="cart-item" aria-label={item.productName}>
      <Link
        to={`/product/${item.productSlug}`}
        className="cart-item-image-link"
        aria-label={`View ${item.productName}`}
        tabIndex={-1}
      >
        <ProductImage src={item.image} alt={item.productName} />
      </Link>

      <div className="cart-item-details">
        <header className="cart-item-header">
          <h3 className="cart-item-name">
            <Link to={`/product/${item.productSlug}`}>
              {item.productName}
            </Link>
          </h3>
          {deliveryOption && (
            <span className="cart-item-delivery">
              <Truck size={13} aria-hidden="true" />
              <span>Special Delivery</span>
              <span className="cart-item-delivery-time">
                Estimated: {deliveryOption.deliveryTime}
              </span>
            </span>
          )}
        </header>

        {variants.length > 0 && (
          <ul className="cart-item-options">
            {variants.map(([name, value]) => (
              <li key={name}>
                <span className="cart-item-option-name">{name}:</span>{' '}
                <span className="cart-item-option-value">{value}</span>
              </li>
            ))}
          </ul>
        )}

        {personalization.length > 0 && (
          <div className="cart-item-personalization">
            <span className="cart-item-personalization-title">
              Personalization
            </span>
            <ul className="cart-item-options">
              {personalization.map(([field, value]) => (
                <li key={field}>
                  <span className="cart-item-option-name">
                    {formatPersonalizationLabel(field)}:
                  </span>{' '}
                  <span className="cart-item-option-value">
                    {formatPersonalizationValue(value)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="cart-item-actions">
          <div className="cart-item-wishlist-group">
            <button
              type="button"
              className="cart-item-wishlist"
              onClick={() => onSaveToWishlist(item.productId)}
              aria-pressed={wishlisted}
            >
              <Heart size={15} aria-hidden="true" />
              {wishlisted ? 'Saved to Wishlist' : 'Save to Wishlist'}
            </button>
            {wishlisted && (
              <span className="cart-item-saved-note" role="status">
                Saved to wishlist.
              </span>
            )}
          </div>
          <button
            type="button"
            className="cart-item-remove"
            onClick={() => onRemove(item.key)}
            aria-label={`Remove ${item.productName} from cart`}
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>Remove</span>
          </button>
        </div>
      </div>

      <div className="cart-item-pricing">
        <span className="cart-item-unit-price">
          {unitPriceDisplay.text}
        </span>
        <CartItemQuantity
          quantity={item.quantity}
          productName={item.productName}
          onQuantityChange={(quantity) => onQuantityChange(item.key, quantity)}
        />
        <span className="cart-item-total">
          <span className="cart-item-total-label">Item total:</span>
          <span className="cart-item-total-value">
            {itemTotalDisplay.text}
          </span>
        </span>
      </div>
    </article>
  )
}

export default memo(CartItem)
