import { useState, useEffect } from 'react'
import { Menu } from 'lucide-react'
import Logo from './Logo'
import SearchBar from './SearchBar'
import HeaderActions from './HeaderActions'
import DesktopNavigation from './DesktopNavigation'
import MobileNavigation from './MobileNavigation'

export default function Header({ cartCount = 0, wishlistCount = 0 }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [isScrolled, setIsScrolled] = useState(false)

  useEffect(() => {
    function handleScroll() {
      setIsScrolled(window.scrollY > 10)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  function openMobileMenu() {
    setMobileMenuOpen(true)
  }

  function closeMobileMenu() {
    setMobileMenuOpen(false)
  }

  return (
    <header className={`site-header ${isScrolled ? 'scrolled' : ''}`} role="banner">
      <div className="header-container">
        <div className="header-top-row">
          <div className="header-left">
            <button
              type="button"
              className="mobile-menu-button"
              onClick={openMobileMenu}
              aria-label="Open navigation menu"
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
            <HeaderActions cartCount={cartCount} wishlistCount={wishlistCount} />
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