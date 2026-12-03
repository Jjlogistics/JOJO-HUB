import { useTranslation } from 'react-i18next'

export default function CartHeader({ cartCount }) {
  const { t, i18n } = useTranslation()
  return (
    <header className="cart-header">
      <h1 className="cart-title">{t('cart.title')}</h1>
      {cartCount > 0 && (
        <p className="cart-count" aria-live="polite">
          {new Intl.NumberFormat(i18n.language).format(cartCount)} {t('cart.items')}
        </p>
      )}
    </header>
  )
}