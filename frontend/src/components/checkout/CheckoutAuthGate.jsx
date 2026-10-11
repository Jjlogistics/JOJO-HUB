import { Link } from 'react-router-dom'
import { Lock, ShoppingCart, UserRound } from 'lucide-react'

export default function CheckoutAuthGate({ redirect, cartCount }) {
  const signInPath = `/login?redirect=${redirect}`
  const signUpPath = `/signup?redirect=${redirect}`

  return (
    <section
      className="checkout-auth-gate"
      aria-labelledby="checkout-auth-heading"
    >
      <div className="checkout-auth-icon" aria-hidden="true">
        <Lock size={30} />
      </div>
      <h2 id="checkout-auth-heading" className="checkout-auth-title">
        Sign in to continue
      </h2>
      <p className="checkout-auth-description">
        Create an account or sign in to continue with your order.
      </p>
      <div className="checkout-auth-actions">
        <Link to={signInPath} className="btn btn-primary">
          <UserRound size={17} aria-hidden="true" />
          Sign In
        </Link>
        <Link to={signUpPath} className="btn btn-secondary">
          Create Account
        </Link>
      </div>
      <p className="checkout-auth-cart-note">
        <ShoppingCart size={14} aria-hidden="true" />
        {cartCount === 1
          ? 'Your cart (1 item) is saved and will be waiting for you.'
          : `Your cart (${cartCount} items) is saved and will be waiting for you.`}
      </p>
    </section>
  )
}