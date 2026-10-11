import { Minus, Plus } from 'lucide-react'

export default function CartItemQuantity({
  quantity,
  productName,
  onQuantityChange,
}) {
  const isMinimum = quantity <= 1

  function handleDecrease() {
    if (!isMinimum) {
      onQuantityChange(quantity - 1)
    }
  }

  function handleIncrease() {
    onQuantityChange(quantity + 1)
  }

  function handleInputChange(event) {
    const value = Number.parseInt(event.target.value, 10)
    if (Number.isNaN(value) || value < 1) {
      onQuantityChange(1)
    } else {
      onQuantityChange(value)
    }
  }

  return (
    <div
      className="cart-item-quantity"
      role="group"
      aria-label={`Quantity for ${productName}`}
    >
      <button
        type="button"
        className="cart-quantity-button"
        onClick={handleDecrease}
        disabled={isMinimum}
        aria-label={`Decrease quantity for ${productName}`}
      >
        <Minus size={16} aria-hidden="true" />
      </button>
      <input
        type="number"
        className="cart-quantity-input"
        value={quantity}
        min="1"
        step="1"
        inputMode="numeric"
        onChange={handleInputChange}
        aria-label="Quantity"
      />
      <button
        type="button"
        className="cart-quantity-button"
        onClick={handleIncrease}
        aria-label={`Increase quantity for ${productName}`}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  )
}