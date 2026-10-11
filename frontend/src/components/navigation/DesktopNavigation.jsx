import { NavLink } from 'react-router-dom'
import CategoryMenu from './CategoryMenu'

const navItems = [
  { to: '/', label: 'Home' },
  { to: '/shop', label: 'Shop' },
  { to: '/about', label: 'About' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/contact', label: 'Contact' },
]

export default function DesktopNavigation({ className = '' }) {
  return (
    <nav className={`desktop-nav ${className}`} aria-label="Main navigation">
      <ul className="nav-list" role="menubar">
        {navItems.map((item) => (
          <li key={item.to} role="none">
            <NavLink
              to={item.to}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              role="menuitem"
            >
              {item.label}
            </NavLink>
          </li>
        ))}
        <li role="none">
          <CategoryMenu />
        </li>
      </ul>
    </nav>
  )
}