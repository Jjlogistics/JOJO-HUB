import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { X, ChevronRight } from 'lucide-react'
import { categories } from '../../data/categories'
import { useAuth } from '../../hooks/useAuth'

const mobileNavItems = [
  { to: '/', label: 'Home' },
  { to: '/shop', label: 'Shop' },
  { to: '/categories', label: 'Categories' },
  { to: '/about', label: 'About' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/contact', label: 'Contact' },
  { to: '/login', label: 'Account' },
]

export default function MobileNavigation({ isOpen, onClose }) {
  const { catalogAdmin } = useAuth()
  const panelRef = useRef(null)
  const previousActiveElement = useRef(null)

  const navItems = catalogAdmin
    ? [...mobileNavItems, { to: '/admin/catalog', label: 'Admin' }]
    : mobileNavItems

  useEffect(() => {
    if (isOpen) {
      previousActiveElement.current = document.activeElement
      document.body.style.overflow = 'hidden'
      panelRef.current?.focus()
    } else {
      document.body.style.overflow = ''
      previousActiveElement.current?.focus()
    }

    return () => {
      document.body.style.overflow = ''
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

  return (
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
        aria-label="Navigation menu"
        tabIndex={-1}
      >
        <div className="mobile-nav-header">
          <span className="mobile-nav-title">Navigation</span>
          <button
            type="button"
            className="mobile-nav-close"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <X size={24} aria-hidden="true" />
          </button>
        </div>

        <nav className="mobile-nav-content" aria-label="Mobile navigation">
          <ul className="mobile-nav-list" role="menu">
            {navItems.map((item) => (
              <li key={item.to} role="none">
                <Link
                  to={item.to}
                  className="mobile-nav-link"
                  role="menuitem"
                  onClick={onClose}
                >
                  {item.label}
                  <ChevronRight size={18} className="mobile-nav-chevron" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>

          <div className="mobile-nav-divider" role="separator" />

          <div className="mobile-nav-categories" role="navigation" aria-label="Product categories">
            <h3 className="mobile-nav-section-title">Categories</h3>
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
  )
}