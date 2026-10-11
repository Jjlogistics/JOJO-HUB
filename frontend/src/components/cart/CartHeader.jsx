export default function CartHeader({ cartCount }) {
  return (
    <header className="cart-header">
      <h1 className="cart-title">Your Cart</h1>
      {cartCount > 0 && (
        <p className="cart-count" aria-live="polite">
          {cartCount === 1 ? '1 item' : `${cartCount} items`}
        </p>
      )}
    </header>
  )
}