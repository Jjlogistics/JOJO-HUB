import { Heart, Minus, Plus, ShoppingBag, Zap } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function ProductPurchase({
  product,
  quantity,
  onQuantityChange,
  onAddToCart,
  onBuyNow,
  isWishlisted,
  onWishlistToggle,
  feedback,
  canAddToCart = true,
  addToCartLabel,
  canBuyNow = false,
  buyNowMessage,
}) {
  const { t } = useTranslation()
  function handleDecrease() {
    onQuantityChange(Math.max(1, quantity - 1))
  }

  function handleIncrease() {
    onQuantityChange(quantity + 1)
  }

  function handleQuantityInput(e) {
    const value = Number.parseInt(e.target.value, 10)
    if (Number.isNaN(value) || value < 1) {
      onQuantityChange(1)
    } else {
      onQuantityChange(value)
    }
  }

  return (
    <section className="product-section product-purchase" aria-labelledby="product-purchase-heading">
      <h2 id="product-purchase-heading" className="sr-only">
        {t('product.purchaseOptions')}
      </h2>
      <div className="product-purchase-controls">
        <div className="product-quantity" role="group" aria-label={t('product.quantity')}>
          <button
            type="button"
            className="product-quantity-button"
            onClick={handleDecrease}
            disabled={quantity <= 1}
            aria-label={t('product.decreaseQuantity')}
          >
            <Minus size={18} aria-hidden="true" />
          </button>
          <input
            type="number"
            className="product-quantity-input"
            value={quantity}
            min="1"
            step="1"
            inputMode="numeric"
            onChange={handleQuantityInput}
            aria-label={t('product.quantity')}
          />
          <button
            type="button"
            className="product-quantity-button"
            onClick={handleIncrease}
            aria-label={t('product.increaseQuantity')}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          className={`product-wishlist-toggle ${isWishlisted ? 'product-wishlist-toggle--active' : ''}`}
          onClick={onWishlistToggle}
          aria-pressed={isWishlisted}
          aria-label={isWishlisted
            ? t('product.removeFromWishlist', { name: product.name })
            : t('product.addToWishlist', { name: product.name })}
        >
          <Heart size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="product-purchase-actions">
        <button
          type="button"
          className="btn btn-primary product-add-to-cart"
          onClick={onAddToCart}
          disabled={!canAddToCart}
        >
          <ShoppingBag size={18} aria-hidden="true" />
          {addToCartLabel || (canAddToCart ? t('product.addToCart') : t('product.priceUnavailable'))}
        </button>
        <button
          type="button"
          className="btn btn-secondary product-buy-now"
          onClick={onBuyNow}
          disabled={!canBuyNow}
          aria-describedby={!canBuyNow ? 'product-buy-now-message' : undefined}
        >
          <Zap size={18} aria-hidden="true" />
          {t('product.buyNow')}
        </button>
      </div>
      {!canBuyNow && (
        <p id="product-buy-now-message" className="product-feedback" role="note">
          {buyNowMessage || t('product.buyNowUnavailable')}
        </p>
      )}
      <div
        className={`product-feedback ${feedback ? `product-feedback--${feedback.type}` : ''}`}
        aria-live="polite"
        role={feedback?.type === 'error' ? 'alert' : 'status'}
      >
        {feedback ? feedback.message : ''}
      </div>
    </section>
  )
}
