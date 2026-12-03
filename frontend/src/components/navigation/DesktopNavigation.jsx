import { NavLink } from 'react-router-dom'
import CategoryMenu from './CategoryMenu'
import { useTranslation } from 'react-i18next'

export default function DesktopNavigation({ className = '' }) {
  const { t } = useTranslation()
  const navItems = [
    { to: '/', label: t('navigation.home') },
    { to: '/shop', label: t('navigation.shop') },
    { to: '/about', label: t('navigation.about') },
    { to: '/how-it-works', label: t('navigation.howItWorks') },
    { to: '/contact', label: t('navigation.contact') }
  ]

  // A plain list of links. The previous menubar/menuitem markup declared a
  // composite widget that no keyboard interaction implemented, and its
  // CategoryMenu child was not an allowed menubar child.
  return (
    <nav className={`desktop-nav ${className}`} aria-label={t('header.mainNavigation')}>
      <ul className="nav-list">
        {navItems.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              {item.label}
            </NavLink>
          </li>
        ))}
        <li>
          <CategoryMenu />
        </li>
      </ul>
    </nav>
  )
}