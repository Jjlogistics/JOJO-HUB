import { Link } from 'react-router-dom'
import { ClipboardList, MessageSquareText } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { getPageMetadata } from '../config/site'

const copy = {
  orders: { icon: ClipboardList, title: 'Order history is not available yet', description: 'JOJO HUB does not currently create persistent orders or verify payments. There are no real orders to display. Order history will be available when secure purchasing and order services are implemented.' },
  reviews: { icon: MessageSquareText, title: 'Reviews are not available yet', description: 'Product reviews and verified-purchase checks are not implemented. There are no customer reviews to display. Reviews can be enabled after trusted purchase verification and review storage are in place.' },
}

export default function AccountEmptyPage({ page }) {
  const metadata = getPageMetadata(page)
  const content = copy[page] || copy.orders
  const Icon = content.icon
  return <div className="account-page">
    <SEO title={metadata.title} description={metadata.description} canonical={metadata.canonical} robots={metadata.robots} />
    <header className="account-page-header"><h1 className="account-page-title">{page === 'orders' ? 'Orders' : 'Reviews'}</h1><p className="account-page-description">Your account activity, when those services are available.</p></header>
    <section className="account-empty-panel" aria-labelledby={`${page}-empty-title`}><div className="account-missing-icon" aria-hidden="true"><Icon size={28} /></div><h2 className="account-status-title" id={`${page}-empty-title`}>{content.title}</h2><p className="account-status-description">{content.description}</p><Link className="btn btn-secondary" to="/account">Return to account</Link></section>
  </div>
}
