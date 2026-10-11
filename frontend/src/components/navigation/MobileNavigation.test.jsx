import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import MobileNavigation from './MobileNavigation'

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
