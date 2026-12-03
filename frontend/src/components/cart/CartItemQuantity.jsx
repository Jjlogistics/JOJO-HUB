import { Minus, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function CartItemQuantity({
  quantity,
  productName,
  onQuantityChange,
  disabled = false,
}) {
  const { t } = useTranslation()
  const isMinimum = quantity <= 1

  function handleDecrease() {
    if (!isMinimum && !disabled) {
      onQuantityChange(quantity - 1)
    }
  }

  function handleIncrease() {
    if (!disabled) onQuantityChange(Math.min(99, quantity + 1))
  }

  function handleInputChange(event) {
    const value = Number.parseInt(event.target.value, 10)
    if (Number.isNaN(value) || value < 1) {
      onQuantityChange(1)
    } else {
      onQuantityChange(Math.min(99, value))
    }
  }

  return (
    <div
      className="cart-item-quantity"
      role="group"
      aria-label={t('cart.cartItemQuantityFor', { name: productName })}
    >
      <button
        type="button"
        className="cart-quantity-button"
        onClick={handleDecrease}
        disabled={isMinimum || disabled}
        aria-label={t('cart.cartItemDecreaseQuantity', { name: productName })}
      >
        <Minus size={16} aria-hidden="true" />
      </button>
      <input
        type="number"
        className="cart-quantity-input"
        value={quantity}
        min="1"
        max="99"
        step="1"
        inputMode="numeric"
        onChange={handleInputChange}
        disabled={disabled}
        aria-label={t('cart.quantity')}
      />
      <button
        type="button"
        className="cart-quantity-button"
        onClick={handleIncrease}
        disabled={disabled}
        aria-label={t('cart.cartItemIncreaseQuantity', { name: productName })}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  )
}
