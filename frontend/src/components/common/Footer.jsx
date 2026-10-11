import { Link } from 'react-router-dom'
import { Globe, ShieldCheck } from 'lucide-react'

const currentYear = new Date().getFullYear()

const shopCategories = [
  { name: 'All Products', href: '/shop' },
  { name: 'Flowers', href: '/shop?category=flower' },
  { name: 'Teddy Bears', href: '/shop?category=teddy-bear' },
  { name: 'Accessories', href: '/shop?category=accessories' },
  { name: 'Shoes', href: '/shop?category=shoes' },
  { name: 'Hand Bags', href: '/shop?category=hand-bags' },
  { name: 'Clothing', href: '/shop?category=cloth' },
]

const customerSupportLinks = [
  { name: 'Contact Us', href: '/contact' },
  { name: 'How It Works', href: '/how-it-works' },
  { name: 'Special Delivery', href: '/special-delivery' },
]

const accountLinks = [
  { name: 'Sign In', href: '/login' },
  { name: 'Create Account', href: '/signup' },
  { name: 'My Account', href: '/account' },
  { name: 'Orders', href: '/account/orders' },
  { name: 'Wishlist', href: '/wishlist' },
]

const informationLinks = [
  { name: 'About JOJO HUB', href: '/about' },
  { name: 'Terms & Conditions', href: '/terms' },
]

const footerGroups = [
  { title: 'SHOP', links: shopCategories },
  { title: 'CUSTOMER SUPPORT', links: customerSupportLinks },
  { title: 'ACCOUNT', links: accountLinks },
  { title: 'INFORMATION', links: informationLinks },
]

export default function Footer() {
  return (
    <footer className="footer" role="contentinfo">
      <div className="footer-main">
        <div className="footer-grid">
          <section className="footer-brand" aria-labelledby="footer-brand-heading">
            <h2 id="footer-brand-heading" className="footer-brand-name">JOJO HUB</h2>
            <p className="footer-brand-tagline">Find something special.</p>
            <p className="footer-brand-description">
              A modern marketplace for thoughtful gifts, personalized products, fashion, accessories and more.
            </p>
            <div className="footer-social" aria-label="Social media" aria-hidden="true">
              {/* Social links will be added when official accounts are confirmed */}
            </div>
          </section>
          <nav className="footer-nav" aria-label="Footer navigation">
            {footerGroups.map((group) => (
              <div key={group.title} className="footer-nav-group">
                <h3 className="footer-nav-title">{group.title}</h3>
                <ul className="footer-nav-list" role="list">
                  {group.links.map((link) => (
                    <li key={link.name}>
                      <Link to={link.href} className="footer-nav-link">
                        {link.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="footer-info">
          <div className="footer-trust">
            <div className="footer-trust-item">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>Purchases and payment processing are not available yet.</span>
            </div>
            <div className="footer-trust-item">
              <Globe size={18} aria-hidden="true" />
              <span>Shipping availability and delivery estimates vary by product, seller and destination.</span>
            </div>
          </div>
        </div>
      </div>
      <div className="footer-bottom">
        <p className="footer-copyright">
          © {currentYear} JOJO HUB. All rights reserved.
        </p>
      </div>
    </footer>
  )
}
