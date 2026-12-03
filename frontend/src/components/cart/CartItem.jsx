import { memo } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Trash2, Truck, AlertTriangle } from 'lucide-react'
import ProductImage from '../common/ProductImage'
import CartItemQuantity from './CartItemQuantity'
import {
  formatPersonalizationLabel,
  formatPersonalizationValue,
} from '../../utils/formatters'
import { useCurrency } from '../../hooks/useCurrency'
import { useTranslation } from 'react-i18next'
import { resolveCartLinePrice } from '../../utils/cartPricing'
import { getProductBySlug } from '../../data/products'
import { getSpecialDeliveryOptionBySlug } from '../../data/specialDelivery'

function formatMajorFromKobo(kobo) {
  return Number.isSafeInteger(kobo) ? kobo / 100 : null
}

function CartItem({
  item,
  wishlisted,
  onQuantityChange,
  onRemove,
  onSaveToWishlist,
  pending = false,
  isServerCart = false,
}) {
  const { t } = useTranslation()
  const { formatPrice } = useCurrency()
  const variants = Object.entries(item.selectedVariants || {})
  const personalization = Object.entries(item.personalization || {})
  const lineKey = item.lineId || item.key
  const serverPriced = isServerCart && Number.isSafeInteger(item.unitPriceKobo)
  let unitPrice, currency, available
  if (serverPriced) {
    unitPrice = formatMajorFromKobo(item.unitPriceKobo)
    currency = item.currency || 'NGN'
    available = item.purchasable !== false && unitPrice !== null
  } else {
    const resolved = resolveCartLinePrice(item)
    unitPrice = resolved.price
    currency = resolved.currency
    available = resolved.available
  }
  const itemTotal = available && unitPrice !== null ? unitPrice * item.quantity : null
  const unitPriceDisplay = !available || unitPrice === null
    ? { text: item.issue ? (item.message || t('cart.priceUnavailable')) : t('cart.priceUnavailable') }
    : formatPrice(unitPrice, currency)
  const itemTotalDisplay = itemTotal === null
    ? { text: t('cart.priceUnavailable') }
    : formatPrice(itemTotal, currency)
  const product = getProductBySlug(item.productSlug || item.slug)
  const deliveryOption = product?.specialDeliveryType
    ? getSpecialDeliveryOptionBySlug(product.specialDeliveryType)
    : null
  const productName = item.productName || item.name || 'Product'
  const productHref = item.productSlug || item.slug ? `/product/${item.productSlug || item.slug}` : '/shop'

  return (
    <article className={`cart-item${item.purchasable === false ? ' cart-item--unavailable' : ''}`} aria-label={productName} aria-busy={pending}>
      <Link
        to={productHref}
        className="cart-item-image-link"
        aria-label={`View ${productName}`}
        tabIndex={-1}
      >
        <ProductImage src={item.image} alt={productName} />
      </Link>

      <div className="cart-item-details">
        <header className="cart-item-header">
          <h3 className="cart-item-name">
            <Link to={productHref}>{productName}</Link>
          </h3>
          {deliveryOption && (
            <span className="cart-item-delivery">
              <Truck size={13} aria-hidden="true" />
              <span>{t('cart.specialDelivery')}</span>
              <span className="cart-item-delivery-time">
                {t('checkout.estimatedTime', { time: deliveryOption.deliveryTime })}
              </span>
            </span>
          )}
          {item.purchasable === false && (
            <p className="cart-item-warning" role="status">
              <AlertTriangle size={14} aria-hidden="true" /> {item.message || t('cart.priceUnavailable')}
            </p>
          )}
          {item.priceChanged === true && Number.isSafeInteger(item.previousUnitPriceKobo) && (
            <p className="cart-item-warning" role="status">
              Price updated. Previous: {formatPrice(formatMajorFromKobo(item.previousUnitPriceKobo), item.currency || 'NGN').text}
            </p>
          )}
        </header>

        {variants.length > 0 && (
          <ul className="cart-item-options">
            {variants.map(([name, value]) => (
              <li key={name}>
                <span className="cart-item-option-name">{name}:</span>{' '}
                <span className="cart-item-option-value">{String(value)}</span>
              </li>
            ))}
          </ul>
        )}

        {personalization.length > 0 && (
          <div className="cart-item-personalization">
            <span className="cart-item-personalization-title">
              {t('product.personalization')}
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
              disabled={pending}
            >
              <Heart size={15} aria-hidden="true" />
              {wishlisted ? t('cart.cartItemSavedToWishlist') : t('cart.cartItemSaveToWishlist')}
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
            onClick={() => onRemove(lineKey)}
            disabled={pending}
            aria-label={t('cart.cartItemRemoveFromCart', { name: productName })}
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>{t('cart.remove')}</span>
          </button>
        </div>
      </div>

      <div className="cart-item-pricing">
        <span className="cart-item-unit-price">{unitPriceDisplay.text}</span>
        <CartItemQuantity
          quantity={item.quantity}
          productName={productName}
          disabled={pending || item.purchasable === false}
          onQuantityChange={(quantity) => onQuantityChange(lineKey, quantity)}
        />
        <span className="cart-item-total">
          <span className="cart-item-total-label">{t('cart.itemTotal')}</span>
          <span className="cart-item-total-value">{itemTotalDisplay.text}</span>
        </span>
      </div>
    </article>
  )
}

export default memo(CartItem)
