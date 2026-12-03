import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import Header from './Header'

// Mock react-i18next
vi.mock('react-i18next', () => ({
  I18nextProvider: ({ children }) => children,
  useTranslation: () => ({
    t: (key) => {
      const en = {
        'navigation.home': 'Home',
        'header.openNavigationMenu': 'Open navigation menu',
        'header.closeNavigationMenu': 'Close navigation menu',
        'header.navigationMenu': 'Navigation menu'
      };
      return en[key] || key;
    }
  })
}))

vi.mock('./Logo', () => ({ default: () => <span aria-label="JOJO HUB - Home">JOJO HUB</span> }))
vi.mock('./SearchBar', () => ({ default: () => <input aria-label="Search products" /> }))
vi.mock('./HeaderActions', () => ({ default: () => <div /> }))
vi.mock('./DesktopNavigation', () => ({ default: () => <nav aria-label="Main navigation" /> }))

function renderHeader() {
  return render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>,
  )
}

describe('Header mobile navigation interaction', () => {
  it('opens the drawer from the hamburger and closes it from the close button', async () => {
    const user = userEvent.setup()
    renderHeader()

    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' })
    await user.click(menuButton)

    expect(menuButton).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('dialog', { name: 'Navigation menu' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Close navigation menu' }))

    expect(menuButton).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('dialog', { name: 'Navigation menu' })).not.toBeInTheDocument()
  })
})
