import { Link } from 'react-router-dom'
import { ShoppingBag } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function CartEmptyState() {
  const { t } = useTranslation()
  return (
    <section className="cart-empty" aria-labelledby="cart-empty-heading">
      <div className="cart-empty-icon" aria-hidden="true">
        <ShoppingBag size={36} />
      </div>
      <h2 id="cart-empty-heading" className="cart-empty-title">
        {t('cart.emptyTitle')}
      </h2>
      <p className="cart-empty-description">
        {t('cart.emptyMessage')}
      </p>
      <Link to="/shop" className="btn btn-primary">
        {t('cart.continueShopping')}
      </Link>
    </section>
  )
}