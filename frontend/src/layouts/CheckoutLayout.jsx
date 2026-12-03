import { Outlet } from 'react-router-dom'
import { CreditCard, MapPin, Truck, Shield } from 'lucide-react'
import CatalogDataNotice from '../components/common/CatalogDataNotice'
import { useTranslation } from 'react-i18next'

export default function CheckoutLayout() {
  const { t } = useTranslation()
  return (
    <main className="checkout-layout">
      <header className="checkout-header">
        <div className="checkout-header-brand">
          <div className="brand-wrap brand-wrap-inline">
            <div className="brand-mark">JH</div>
            <span className="brand-name">JOJO HUB</span>
          </div>
          <span className="checkout-secure-badge" aria-label={t('checkout.secure')}>
            <Shield size={14} aria-hidden="true" />
            {t('checkout.secure')}
          </span>
        </div>

        <div className="checkout-meta">
          <span><MapPin size={14} /> {t('checkout.deliveryAddress')}</span>
          <span><Truck size={14} /> {t('checkout.shipping')}</span>
          <span><CreditCard size={14} /> {t('checkout.paymentDemo')}</span>
        </div>
      </header>

      <CatalogDataNotice />

      <Outlet />
    </main>
  )
}
