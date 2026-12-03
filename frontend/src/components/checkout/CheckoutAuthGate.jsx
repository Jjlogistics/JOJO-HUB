import { Link } from 'react-router-dom'
import { Lock, ShoppingCart, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function CheckoutAuthGate({ redirect, cartCount }) {
  const { t } = useTranslation()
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
        {t('checkout.signInToContinue')}
      </h2>
      <p className="checkout-auth-description">
        {t('checkout.authDescription')}
      </p>
      <div className="checkout-auth-actions">
        <Link to={signInPath} className="btn btn-primary">
          <UserRound size={17} aria-hidden="true" />
          {t('checkout.signInButton')}
        </Link>
        <Link to={signUpPath} className="btn btn-secondary">
          {t('checkout.createAccountButton')}
        </Link>
      </div>
      <p className="checkout-auth-cart-note">
        <ShoppingCart size={14} aria-hidden="true" />
        {cartCount === 1
          ? t('checkout.cartSavedItem', { count: cartCount })
          : t('checkout.cartSavedItems', { count: cartCount })}
      </p>
    </section>
  )
}
