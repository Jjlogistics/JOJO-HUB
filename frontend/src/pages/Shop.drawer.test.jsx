import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { describe, expect, it } from 'vitest'
import Shop from './Shop'
import { AppProvider } from '../context/AppProvider'
import { AuthProvider } from '../context/AuthProvider'
import { CurrencyProvider } from '../context/CurrencyProvider'

function renderShop(url = '/shop') {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
        <AppProvider>
          <AuthProvider>
            <CurrencyProvider>
              <Shop />
            </CurrencyProvider>
          </AuthProvider>
        </AppProvider>
      </MemoryRouter>
    </HelmetProvider>,
  )
}

async function openFilterDrawer(user) {
  await user.click(screen.getByRole('button', { name: /open filters/i }))
  return screen.getByRole('dialog', { name: 'Filters' })
}

describe('Shop filter drawer keyboard accessibility', () => {
  it('moves keyboard focus into the drawer when it opens', async () => {
    const user = userEvent.setup()
    renderShop()

    const dialog = await openFilterDrawer(user)

    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toContainElement(document.activeElement)
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Close filters' }),
    )
  })

  it('wraps Tab from the last focusable element back to the first', async () => {
    const user = userEvent.setup()
    renderShop()

    const dialog = await openFilterDrawer(user)
    const closeButton = within(dialog).getByRole('button', {
      name: 'Close filters',
    })
    const applyButton = within(dialog).getByRole('button', { name: 'Apply' })

    applyButton.focus()
    await user.tab()

    expect(document.activeElement).toBe(closeButton)
  })

  it('wraps Shift+Tab from the first focusable element to the last', async () => {
    const user = userEvent.setup()
    renderShop()

    const dialog = await openFilterDrawer(user)
    const closeButton = within(dialog).getByRole('button', {
      name: 'Close filters',
    })
    const applyButton = within(dialog).getByRole('button', { name: 'Apply' })

    expect(document.activeElement).toBe(closeButton)

    await user.tab({ shift: true })

    expect(document.activeElement).toBe(applyButton)
  })

  it('closes on Escape and restores focus to the filter trigger', async () => {
    const user = userEvent.setup()
    renderShop()

    await openFilterDrawer(user)
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Open filters' }),
    )
  })

  it('keeps filter controls operable while the drawer is open', async () => {
    const user = userEvent.setup()
    renderShop()

    const dialog = await openFilterDrawer(user)

    await user.click(within(dialog).getByRole('radio', { name: 'Flower' }))
    await user.click(
      within(dialog).getByRole('radio', { name: 'Fresh Bouquets' }),
    )

    expect(
      screen.getByRole('link', { name: 'View Classic Rose Bouquet' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Showing 1 of 1 products')).toBeInTheDocument()
  })

  it('keeps the selected filters after the drawer closes', async () => {
    const user = userEvent.setup()
    renderShop()

    const dialog = await openFilterDrawer(user)
    await user.click(within(dialog).getByRole('radio', { name: 'Flower' }))
    await user.click(
      within(dialog).getByRole('radio', { name: 'Fresh Bouquets' }),
    )
    await user.keyboard('{Escape}')

    expect(
      screen.getByRole('link', { name: 'View Classic Rose Bouquet' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Showing 1 of 1 products')).toBeInTheDocument()
  })

  it('preserves the current selection when the drawer is reopened', async () => {
    const user = userEvent.setup()
    renderShop()

    const dialog = await openFilterDrawer(user)
    await user.click(within(dialog).getByRole('radio', { name: 'Flower' }))
    await user.keyboard('{Escape}')

    const reopened = await openFilterDrawer(user)

    expect(
      within(reopened).getByRole('radio', { name: 'Flower' }),
    ).toBeChecked()
    expect(
      within(reopened).getByRole('radio', { name: 'Fresh Bouquets' }),
    ).toBeInTheDocument()
  })

  it('treats the desktop sidebar as regular content, not a modal dialog', () => {
    renderShop()

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    const sidebar = screen.getByRole('complementary', {
      name: 'Product filters',
    })
    expect(sidebar).toBeInTheDocument()
    expect(
      within(sidebar).getByRole('radio', { name: 'Flower' }),
    ).toBeInTheDocument()
  })
})
