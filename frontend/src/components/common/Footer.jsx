import { Link } from 'react-router-dom'
import { Info, Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useCatalogSnapshot } from '../../data/products'
import { categories as staticCategories } from '../../data/categories'

const currentYear = new Date().getFullYear()

export default function Footer() {
  const { t } = useTranslation()
  const catalog = useCatalogSnapshot()
  // Only an API catalog carries its own category list; every other source
  // uses the static category set, matching the desktop and mobile menus.
  const categories = catalog.source === 'mongo-api' ? catalog.categories : staticCategories
  const products = catalog.products || []

  // Footer category links are limited to categories that have products in the
  // active catalog, so customers never land on an empty category from the
  // footer. With no products (e.g. production before a verified catalog is
  // configured), no category links are rendered.
  const footerCategorySlugs = categories.filter((category) =>
    products.some((product) => product.categorySlug === category.slug),
  ).map((category) => category.slug)

  const footerSections = [
    {
      title: 'customerCare',
      links: [
        { key: 'contact', href: '/contact' },
        { key: 'howItWorks', href: '/how-it-works' },
        { key: 'specialDelivery', href: '/special-delivery' },
      ],
    },
    {
      title: 'information',
      links: [
        { key: 'about', href: '/about' },
        { key: 'terms', href: '/terms' },
      ],
    },
    {
      title: 'shop',
      links: [
        { key: 'allProducts', href: '/shop' },
        { key: 'categories', href: '/categories' },
        ...footerCategorySlugs.map((slug) => ({
          key: slug,
          href: `/shop?category=${slug}`,
        })),
      ],
    },
    {
      title: 'account',
      links: [
        { key: 'myAccount', href: '/account' },
        { key: 'orders', href: '/account/orders' },
        { key: 'wishlist', href: '/wishlist' },
        { key: 'signIn', href: '/login' },
      ],
    },
  ]

  return (
    <footer className="footer" role="contentinfo">
      <div className="footer-main">
        <div className="footer-grid">
          <section className="footer-brand" aria-labelledby="footer-brand-heading">
            <Link to="/" className="footer-brand-logo">
              <h2 id="footer-brand-heading" className="footer-brand-name">JOJO HUB</h2>
            </Link>
            <p className="footer-brand-tagline">{t('footer.tagline')}</p>
            <p className="footer-brand-description">
              {t('footer.description') || 'Discover thoughtful gifts, personalized products, and everyday essentials in one convenient marketplace.'}
            </p>
          </section>

          <nav className="footer-nav" aria-label={t('footer.navigation')}>
            {footerSections.map((group) => (
              <div key={group.title} className="footer-nav-group">
                <h3 className="footer-nav-title">{t(`footer.${group.title === 'customerCare' ? 'support' : group.title === 'information' ? 'information' : group.title}`)}</h3>
                <ul className="footer-nav-list">
                  {group.links.map((link) => (
                    <li key={link.key}>
                      <Link to={link.href} className="footer-nav-link">
                        {t(`footer.${link.key}`, { defaultValue: link.key })}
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
              <Info size={18} aria-hidden="true" />
              <span>{t('footer.purchasesUnavailable')}</span>
            </div>
            <div className="footer-trust-item">
              <Globe size={18} aria-hidden="true" />
              <span>{t('footer.shippingNotice')}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="footer-bottom-inner">
          <p className="footer-copyright">
            © {currentYear} JOJO HUB. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  )
}
