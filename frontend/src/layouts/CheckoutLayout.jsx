import { Outlet } from 'react-router-dom'
import { CreditCard, MapPin, Truck } from 'lucide-react'
import CatalogDataNotice from '../components/common/CatalogDataNotice'

export default function CheckoutLayout() {
  return (
    <main className="checkout-layout">
      <header className="checkout-header">
        <div className="brand-wrap brand-wrap-inline">
          <div className="brand-mark">JH</div>
          <span className="brand-name">JOJO HUB</span>
        </div>

        <div className="checkout-meta">
          <span><MapPin size={16} /> Address entry</span>
          <span><Truck size={16} /> Delivery</span>
          <span><CreditCard size={16} /> Payments unavailable</span>
        </div>
      </header>

      <CatalogDataNotice />

      <Outlet />
    </main>
  )
}
