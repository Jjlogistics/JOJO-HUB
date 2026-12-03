import { useRef, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Grid } from 'lucide-react'
import { categories } from '../../data/categories'
import { useTranslation } from 'react-i18next'

export default function CategoryMenu({ className = '' }) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target) && triggerRef.current && !triggerRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setIsOpen(false)
        triggerRef.current?.focus()
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'hidden'
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [isOpen])

  function toggleMenu() {
    setIsOpen((prev) => !prev)
  }

  function closeMenu() {
    setIsOpen(false)
  }

  return (
    <div className={`category-menu ${className}`} role="navigation" aria-label={t('header.productCategories')}>
      <button
        ref={triggerRef}
        type="button"
        className="category-trigger"
        aria-expanded={isOpen}
        aria-controls="category-mega-menu"
        aria-haspopup="true"
        onClick={toggleMenu}
      >
        <Grid size={18} className="icon" aria-hidden="true" />
        <span className="trigger-label">{t('header.categoriesTitle')}</span>
        <ChevronDown size={16} className={`chevron ${isOpen ? 'open' : ''}`} aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          ref={menuRef}
          id="category-mega-menu"
          className="mega-menu"
          role="menu"
          aria-orientation="vertical"
        >
          <div className="mega-menu-inner">
            <div className="mega-menu-grid">
              {categories.map((category) => (
                <Link
                  key={category.id}
                  to={`/shop?category=${category.slug}`}
                  className="mega-menu-item"
                  role="menuitem"
                  onClick={closeMenu}
                >
                  <span className="item-name">{category.name}</span>
                </Link>
              ))}
            </div>
            <div className="mega-menu-footer">
              <Link to="/categories" className="view-all-link" onClick={closeMenu}>
                {t('header.viewAllCategories')}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}