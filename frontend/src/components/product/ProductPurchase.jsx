import { Heart, Minus, Plus, ShoppingBag } from 'lucide-react'

export default function ProductPurchase({
  product,
  quantity,
  onQuantityChange,
  onAddToCart,
  isWishlisted,
  onWishlistToggle,
  feedback,
  canAddToCart = true,
  addToCartLabel,
}) {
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
        Purchase options
      </h2>
      <div className="product-purchase-controls">
        <div className="product-quantity" role="group" aria-label="Quantity">
          <button
            type="button"
            className="product-quantity-button"
            onClick={handleDecrease}
            disabled={quantity <= 1}
            aria-label="Decrease quantity"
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
            aria-label="Quantity"
          />
          <button
            type="button"
            className="product-quantity-button"
            onClick={handleIncrease}
            aria-label="Increase quantity"
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          className={`product-wishlist-toggle ${isWishlisted ? 'product-wishlist-toggle--active' : ''}`}
          onClick={onWishlistToggle}
          aria-pressed={isWishlisted}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
        >
          <Heart size={20} aria-hidden="true" />
        </button>
      </div>
      <button
        type="button"
        className="btn btn-primary product-add-to-cart"
        onClick={onAddToCart}
        disabled={!canAddToCart}
      >
        <ShoppingBag size={18} aria-hidden="true" />
        {addToCartLabel || (canAddToCart ? 'Add to Cart' : 'Price unavailable')}
      </button>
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
