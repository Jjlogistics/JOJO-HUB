import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import MobileNavigation from './MobileNavigation'

// Mock react-i18next
vi.mock('react-i18next', () => ({
  I18nextProvider: ({ children }) => children,
  useTranslation: () => ({
    t: (key) => {
      const en = {
        'header.navigationMenu': 'Navigation menu',
        'header.mobileNavigation': 'Mobile navigation',
        'header.productCategories': 'Product categories',
        'header.navigationTitle': 'Navigation',
        'header.categoriesTitle': 'Categories',
        'header.viewAllCategories': 'View all categories',
        'header.openNavigationMenu': 'Open navigation menu',
        'header.closeNavigationMenu': 'Close navigation menu',
        'header.siteSearch': 'Site search',
        'header.searchProductsGiftsMore': 'Search products, gifts and more',
        'header.clearSearch': 'Clear search',
        'navigation.home': 'Home',
        'navigation.shop': 'Shop',
        'navigation.about': 'About',
        'navigation.howItWorks': 'How It Works',
        'navigation.contact': 'Contact',
        'navigation.categories': 'Categories',
        'navigation.account': 'Account'
      };
      return en[key] || key;
    }
  })
}))

function renderNavigation(isOpen = true) {
  const onClose = vi.fn()
  render(
    <MemoryRouter>
      <MobileNavigation isOpen={isOpen} onClose={onClose} />
    </MemoryRouter>,
  )
  return onClose
}

function getPanel() {
  return screen.getByRole('dialog', { name: 'Navigation menu' })
}

describe('MobileNavigation keyboard accessibility', () => {
  it('moves focus into the navigation panel when it opens', () => {
    renderNavigation()

    const panel = getPanel()
    expect(panel).toHaveAttribute('aria-modal', 'true')
    expect(panel).toHaveAttribute('id', 'mobile-nav-panel')
    expect(document.activeElement).toBe(panel)
  })

  it('exposes navigation as ordinary links instead of an incomplete menu widget', () => {
    renderNavigation()

    const panel = getPanel()
    expect(within(panel).getByRole('navigation', { name: 'Mobile navigation' }))
      .toBeInTheDocument()
    expect(within(panel).getAllByRole('link').length).toBeGreaterThan(0)
    expect(within(panel).queryByRole('menu')).not.toBeInTheDocument()
  })

  it('wraps Tab from the last focusable element back to the first', async () => {
    const user = userEvent.setup()
    renderNavigation()

    const panel = getPanel()
    const closeButton = screen.getByRole('button', {
      name: 'Close navigation menu',
    })
    const links = within(panel).getAllByRole('link')
    const lastLink = links[links.length - 1]

    lastLink.focus()
    await user.tab()

    expect(document.activeElement).toBe(closeButton)
  })

  it('wraps Shift+Tab from the first focusable element to the last', async () => {
    const user = userEvent.setup()
    renderNavigation()

    const panel = getPanel()
    const closeButton = screen.getByRole('button', {
      name: 'Close navigation menu',
    })
    const links = within(panel).getAllByRole('link')
    const lastLink = links[links.length - 1]

    closeButton.focus()
    await user.tab({ shift: true })

    expect(document.activeElement).toBe(lastLink)
  })

  it('closes on Escape', async () => {
    const user = userEvent.setup()
    const onClose = renderNavigation()

    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('does not render a dialog when closed', () => {
    renderNavigation(false)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps category links inside the modal panel', () => {
    renderNavigation()

    const panel = getPanel()
    const categories = within(panel).getAllByRole('link', {
      name: /flower|teddy|accessor|shoe|bag|cloth|gift/i,
    })
    expect(categories.length).toBeGreaterThan(0)
    categories.forEach((link) => {
      expect(panel).toContainElement(link)
    })
  })
})

describe('MobileNavigation positioning', () => {
  it('portals the drawer to the document and restores the page scroll on close', () => {
    const originalScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY')
    const originalScrollTo = window.scrollTo
    const originalBodyPosition = document.body.style.position
    const originalBodyOverflow = document.body.style.overflow
    const originalRootOverflow = document.documentElement.style.overflow
    let scrollPosition = 420
    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      get: () => scrollPosition,
    })
    const scrollTo = vi.fn((_x, y) => {
      scrollPosition = y
    })
    Object.defineProperty(window, 'scrollTo', { configurable: true, value: scrollTo })
    document.body.style.position = 'relative'
    document.body.style.overflow = 'auto'
    document.documentElement.style.overflow = 'scroll'

    const onClose = vi.fn()
    const { unmount } = render(
      <MemoryRouter>
        <MobileNavigation isOpen onClose={onClose} />
      </MemoryRouter>,
    )

    const panel = getPanel()
    expect(panel.parentElement).toBe(document.body)
    expect(document.body.style.position).toBe('fixed')
    expect(document.body.style.top).toBe('-420px')
    expect(document.documentElement.style.overflow).toBe('hidden')

    scrollPosition = 0
    unmount()

    expect(document.body.style.position).toBe('relative')
    expect(document.body.style.overflow).toBe('auto')
    expect(document.documentElement.style.overflow).toBe('scroll')
    expect(scrollTo).toHaveBeenCalledWith(0, 420)

    document.body.style.position = originalBodyPosition
    document.body.style.overflow = originalBodyOverflow
    document.documentElement.style.overflow = originalRootOverflow
    Object.defineProperty(window, 'scrollTo', { configurable: true, value: originalScrollTo })
    if (originalScrollY) Object.defineProperty(window, 'scrollY', originalScrollY)
    else delete window.scrollY
  })
})
