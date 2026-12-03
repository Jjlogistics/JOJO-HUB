import { useState } from 'react'
import { Menu } from 'lucide-react'
import Logo from './Logo'
import SearchBar from './SearchBar'
import HeaderActions from './HeaderActions'
import DesktopNavigation from './DesktopNavigation'
import MobileNavigation from './MobileNavigation'
import { useTranslation } from 'react-i18next'

export default function Header({ cartCount = 0, wishlistCount = 0 }) {
  const { t } = useTranslation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  function openMobileMenu() {
    setMobileMenuOpen(true)
  }

  function closeMobileMenu() {
    setMobileMenuOpen(false)
  }

  return (
    <header className="site-header" role="banner">
      <div className="header-container">
        <div className="header-top-row">
          <div className="header-left">
            <button
              type="button"
              className="mobile-menu-button"
              onClick={openMobileMenu}
              aria-label={t('header.openNavigationMenu')}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-panel"
            >
              <Menu size={24} aria-hidden="true" />
            </button>
            <Logo />
          </div>

          <div className="header-center desktop-only">
            <SearchBar />
          </div>

          <div className="header-right">
            <HeaderActions 
              cartCount={cartCount} 
              wishlistCount={wishlistCount} 
            />
          </div>
        </div>

        <div className="header-bottom-row desktop-only">
          <DesktopNavigation />
        </div>

        <div className="header-mobile-search mobile-only" role="search">
          <SearchBar />
        </div>
      </div>

      <MobileNavigation isOpen={mobileMenuOpen} onClose={closeMobileMenu} />
    </header>
  )
}