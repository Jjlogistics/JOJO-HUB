import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { X, ChevronRight } from 'lucide-react'
import { useCatalogSnapshot } from '../../data/products'
import { categories as staticCategories } from '../../data/categories'
import { useTranslation } from 'react-i18next'

export default function MobileNavigation({ isOpen, onClose }) {
  const { t } = useTranslation()
  const panelRef = useRef(null)
  const catalog = useCatalogSnapshot()
  // Only an API catalog carries its own category list; every other source
  // uses the static category set, matching the desktop menu and footer.
  const catalogCategories = catalog.source === 'mongo-api' ? catalog.categories : staticCategories
  const categories = catalogCategories.filter((category) =>
    (catalog.products || []).some((product) => product.categorySlug === category.slug),
  )

  const mobileNavItems = [
    { to: '/', label: t('navigation.home') },
    { to: '/shop', label: t('navigation.shop') },
    { to: '/categories', label: t('header.categoriesTitle') },
    { to: '/about', label: t('navigation.about') },
    { to: '/how-it-works', label: t('navigation.howItWorks') },
    { to: '/contact', label: t('navigation.contact') },
    { to: '/login', label: t('navigation.account') }
  ]

  useEffect(() => {
    if (!isOpen) return undefined

    const body = document.body
    const root = document.documentElement
    const previousActiveElement = document.activeElement
    const scrollY = window.scrollY
    const originalBodyStyles = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
    }
    const originalRootOverflow = root.style.overflow

    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
    body.style.overflow = 'hidden'
    root.style.overflow = 'hidden'
    panelRef.current?.focus()

    return () => {
      Object.assign(body.style, originalBodyStyles)
      root.style.overflow = originalRootOverflow
      if (window.scrollY !== scrollY) window.scrollTo(0, scrollY)
      if (previousActiveElement instanceof HTMLElement && previousActiveElement.isConnected) {
        previousActiveElement.focus()
      }
    }
  }, [isOpen])

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && isOpen) {
        onClose()
        return
      }
      if (e.key !== 'Tab' || !isOpen) return

      const panel = panelRef.current
      if (!panel) return

      const focusable = Array.from(
        panel.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute('hidden'))

      // Nothing to trap on: swallow Tab so focus cannot
      // leave the empty dialog instead of throwing.
      if (focusable.length === 0) {
        e.preventDefault()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (e.shiftKey) {
        if (
          document.activeElement === first ||
          !panel.contains(document.activeElement)
        ) {
          e.preventDefault()
          last.focus()
        }
      } else if (
        document.activeElement === last ||
        !panel.contains(document.activeElement)
      ) {
        e.preventDefault()
        first.focus()
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return createPortal((
    <>
      <div
        className="mobile-nav-overlay"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        ref={panelRef}
        id="mobile-nav-panel"
        className="mobile-nav-panel"
        role="dialog"
        aria-modal="true"
        aria-label={t('header.navigationMenu')}
        tabIndex={-1}
      >
        <div className="mobile-nav-header">
          <span className="mobile-nav-title">{t('header.navigationTitle')}</span>
          <button
            type="button"
            className="mobile-nav-close"
            onClick={onClose}
            aria-label={t('header.closeNavigationMenu')}
          >
            <X size={24} aria-hidden="true" />
          </button>
        </div>

        <nav className="mobile-nav-content" aria-label={t('header.mobileNavigation')}>
          <ul className="mobile-nav-list">
            {mobileNavItems.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="mobile-nav-link"
                  onClick={onClose}
                >
                  {item.label}
                  <ChevronRight size={18} className="mobile-nav-chevron" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>

          <div className="mobile-nav-divider" role="separator" />

          <div className="mobile-nav-categories" role="navigation" aria-label={t('header.productCategories')}>
            <h3 className="mobile-nav-section-title">{t('header.categoriesTitle')}</h3>
            <ul className="mobile-category-list" role="list">
              {categories.map((category) => (
                <li key={category.id}>
                <Link
                  to={`/shop?category=${category.slug}`}
                  className="mobile-category-link"
                  onClick={onClose}
                >
                  {category.name}
                  <ChevronRight size={16} className="mobile-category-chevron" aria-hidden="true" />
                </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </aside>
    </>
  ), document.body)
}
