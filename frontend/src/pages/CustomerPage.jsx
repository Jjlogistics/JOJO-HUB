import { Link } from 'react-router-dom'
import { ArrowRight, CalendarClock, CircleHelp, PackageSearch } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { getPageMetadata } from '../config/site'
import { products } from '../data/products'
import { specialDeliveryOptions } from '../data/specialDelivery'

function PageFrame({ page, eyebrow, title, intro, children }) {
  const metadata = getPageMetadata(page)
  return <main className="customer-page page-shell">
    <SEO title={metadata.title} description={metadata.description} robots={metadata.robots} canonical={metadata.canonical} />
    <header className="customer-page-header">
      <p className="customer-eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p>{intro}</p>
    </header>
    {children}
  </main>
}

function AboutPage() {
  const categories = [...new Set(products.map((product) => product.category).filter(Boolean))]
  const categoryLabels = categories.length ? categories.join(', ') : 'fashion, accessories and thoughtful gifts'
  return <PageFrame page="about" eyebrow="About JOJO HUB" title="Find something special." intro="JOJO HUB is a marketplace for thoughtful gifts, personalized keepsakes, fashion and accessories—made for moments when you want to choose something personal." >
    <section className="customer-card customer-about-card">
      <h2>A place for thoughtful finds</h2>
      <p>Explore a developing collection of products for personal style, meaningful gestures and everyday gifting. The development catalog currently highlights {categoryLabels}. Catalog entries shown during development are samples and are not confirmed supplier listings or offers for sale.</p>
      <Link className="btn btn-primary" to="/shop">Browse the catalog <ArrowRight size={16} aria-hidden="true" /></Link>
    </section>
  </PageFrame>
}

function HowItWorksPage() {
  const steps = [
    ['Browse the catalog', 'Search products and explore categories. Current catalog entries are development samples.'],
    ['Review a product', 'Open its details and choose any listed variant. Personalization inputs are for development browsing only.'],
    ['Prepare delivery details', 'The checkout page can collect an address and display delivery information for evaluation.'],
    ['Check delivery guidance', 'Standard estimates depend on destination. Special-delivery guidance is limited to the destinations and item types listed below.'],
  ]
  return <PageFrame page="how-it-works" eyebrow="Customer guide" title="How JOJO HUB works" intro="Browse the catalog and learn how the intended shopping journey is planned. Real purchasing is not enabled yet." >
    <ol className="customer-steps">{steps.map(([title, description], index) => <li className="customer-card" key={title}><span className="customer-step-number" aria-hidden="true">{index + 1}</span><div><h2>{title}</h2><p>{description}</p></div></li>)}</ol>
    <section className="customer-callout" aria-labelledby="purchase-status-title"><h2 id="purchase-status-title">Purchasing is not enabled</h2><p>There are no verified catalog prices, payment processing or persistent order service yet. Browsing and address entry do not place an order. Do not submit payment details.</p><Link to="/special-delivery">Read delivery guidance <ArrowRight size={16} aria-hidden="true" /></Link></section>
  </PageFrame>
}

function ContactPage() {
  return <PageFrame page="contact" eyebrow="Support" title="Contact JOJO HUB" intro="We do not yet have a verified support contact or message-submission service configured." >
    <section className="customer-card customer-limitation" aria-labelledby="contact-limitation-title"><CircleHelp size={26} aria-hidden="true"/><h2 id="contact-limitation-title">Contact service is not connected</h2><p>This site currently has no verified email address, phone number, business address or backend for sending customer messages. We cannot receive a message from this page yet, so there is no contact form to submit.</p><p>Please check back after an official support channel is published.</p></section>
  </PageFrame>
}

function TermsPage() {
  return <PageFrame page="terms" eyebrow="Information" title="Terms & Conditions" intro="This page summarizes the current limits of the JOJO HUB development site. It is not a legally reviewed set of marketplace terms." >
    <div className="customer-prose">
      <section><h2>Development catalog</h2><p>Products currently displayed may be sample data used to develop the site. They are not verified supplier listings, prices, availability or an offer to sell. No supplier or product claims should be inferred from sample content.</p></section>
      <section><h2>Purchases and payments</h2><p>Online purchasing, payment processing and persistent order creation are not implemented. Cart and checkout screens are for development only and do not confirm an order or payment.</p></section>
      <section><h2>Delivery information</h2><p>Delivery timeframes are estimates, not guarantees. Serviceability is not validated against a live provider network. Any shipping or delivery details shown while the catalog remains in development are informational only.</p></section>
      <section><h2>Details still to be confirmed</h2><p>Final marketplace terms, privacy information, cancellation and refund rules, seller responsibilities, governing law and operational policies require confirmation and legal review before launch.</p></section>
    </div>
  </PageFrame>
}

function SpecialDeliveryPage() {
  return <PageFrame page="special-delivery" eyebrow="Delivery guidance" title="Special delivery" intro="The following are planned delivery estimates for eligible locations in the USA and Canada. An estimate is not a guaranteed delivery date." >
    <div className="delivery-estimate-grid">{specialDeliveryOptions.map((option) => <article className="customer-card delivery-estimate" key={option.id}><img src={option.visual} alt="" /><div><h2>{option.name}</h2><p className="delivery-estimate-time"><CalendarClock size={17} aria-hidden="true" />{option.deliveryTime}</p><p>Eligible destinations: {option.countries.join(' and ')}.</p></div></article>)}</div>
    <section className="customer-callout"><h2>Location and catalog limitations</h2><p>Service depends on whether a location can be served. The site does not query a live delivery provider or validate every address. No verified special-delivery products are currently configured in the production catalog; the development catalog is sample data.</p><p>For standard delivery, current estimates are 7–10 working days for USA addresses and 10–15 working days outside the USA. These are estimates, not guarantees. A flat shipping fee of ₦5,000 is intended to be shown at checkout after address entry.</p><p>Where special delivery is unavailable, checkout currently offers store-pickup guidance; pickup locations are not confirmed. Real purchases and payments are not available.</p><Link to="/shop">Browse development catalog <PackageSearch size={16} aria-hidden="true" /></Link></section>
  </PageFrame>
}

const pages = { about: AboutPage, 'how-it-works': HowItWorksPage, contact: ContactPage, terms: TermsPage, 'special-delivery': SpecialDeliveryPage }
export default function CustomerPage({ page }) { const Page = pages[page] || AboutPage; return <Page /> }
