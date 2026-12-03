import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import HeaderActions from './HeaderActions'
import { NotificationProvider } from '../../context/NotificationContext'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import i18n from '../../i18n'

function LocationDisplay() {
  const location = useLocation()
  return <output aria-label="Current path">{location.pathname}</output>
}

const navigate = vi.hoisted(() => vi.fn())
const signOut = vi.hoisted(() => vi.fn())
const authState = vi.hoisted(() => ({ isAuthenticated: true }))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useNavigate: () => navigate,
  }
})

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    isAuthenticated: authState.isAuthenticated,
    signOut,
  }),
}))

function renderHeaderActions(props = {}, contextOverrides = {}) {
  const defaultContextValue = {
    unreadCount: 0,
    notifications: [],
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
    loading: false
  }

  return render(
    <MemoryRouter>
      <NotificationProvider value={{ ...defaultContextValue, ...contextOverrides }}>
        <CurrencyProvider>
          <HeaderActions {...props} />
        </CurrencyProvider>
        <LocationDisplay />
      </NotificationProvider>
    </MemoryRouter>,
  )
}

afterEach(() => {
  // Reset the language to English after each test
  i18n.changeLanguage('en')
})

describe('HeaderActions sign out', () => {
  beforeEach(() => {
    navigate.mockClear()
    signOut.mockReset()
    authState.isAuthenticated = true
  })

  it('shows the sign out button only when authenticated', () => {
    const contextValue = { unreadCount: 0, notifications: [], markAsRead: vi.fn(), markAllAsRead: vi.fn(), loading: false }
    const { rerender } = renderHeaderActions({}, contextValue)
    expect(
      screen.getByRole('button', { name: i18n.t('header.signOut') }),
    ).toBeInTheDocument()

    authState.isAuthenticated = false
    rerender(
      <MemoryRouter>
        <NotificationProvider value={contextValue}>
          <CurrencyProvider>
            <HeaderActions />
          </CurrencyProvider>
        </NotificationProvider>
      </MemoryRouter>,
    )
    expect(
      screen.queryByRole('button', { name: i18n.t('header.signOut') }),
    ).not.toBeInTheDocument()
  })

  it('keeps the item count attached to the cart link', () => {
    renderHeaderActions({ cartCount: 12 })

    const cartLink = screen.getByRole('link', { name: `${i18n.t('header.shoppingCart')}, 12 ${i18n.t('header.cartItems')}` })
    expect(within(cartLink).getByText('12')).toBeInTheDocument()
    expect(cartLink).toHaveClass('cart-button')
  })

  it('clears the authenticated session and redirects to the homepage', async () => {
    const user = userEvent.setup()
    signOut.mockResolvedValue(undefined)

    renderHeaderActions()

    await user.click(screen.getByRole('button', { name: i18n.t('header.signOut') }))

    expect(signOut).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith('/', { replace: true })
  })

  it('prevents duplicate submissions while signing out', async () => {
    const user = userEvent.setup()
    let resolveSignOut
    signOut.mockImplementation(
      () => {
        return new Promise((resolve) => {
          resolveSignOut = resolve
        })
      },
    )

    renderHeaderActions()

    const button = screen.getByRole('button', { name: i18n.t('header.signOut') })
    await user.click(button)
    await user.click(button)

    expect(signOut).toHaveBeenCalledTimes(1)
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toHaveAttribute('aria-label', i18n.t('header.signingOut'))

    resolveSignOut(undefined)
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/', { replace: true }))
  })

  it('shows an error and stays signed in when sign out fails', async () => {
    const user = userEvent.setup()
    signOut.mockRejectedValue({ code: 'NETWORK_ERROR' })

    renderHeaderActions()

    await user.click(screen.getByRole('button', { name: i18n.t('header.signOut') }))

    expect(signOut).toHaveBeenCalledTimes(1)
    expect(navigate).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to connect')
    expect(
      screen.getByRole('button', { name: i18n.t('header.signOut') }),
    ).toBeEnabled()
  })
})

describe('HeaderActions cart badge', () => {
  it('keeps the item count attached to the cart link', () => {
    renderHeaderActions({ cartCount: 12 })

    const cartLink = screen.getByRole('link', { name: `${i18n.t('header.shoppingCart')}, 12 ${i18n.t('header.cartItems')}` })
    expect(within(cartLink).getByText('12')).toBeInTheDocument()
    expect(cartLink).toHaveClass('cart-button')
  })
})

describe('HeaderActions account navigation', () => {
  beforeEach(() => {
    authState.isAuthenticated = true
  })

  it('navigates directly to the dashboard when authenticated', async () => {
    const user = userEvent.setup()
    renderHeaderActions()

    await user.click(screen.getByRole('link', { name: i18n.t('header.yourAccountDashboard') }))

    expect(screen.getByLabelText('Current path')).toHaveTextContent('/account')
    expect(signOut).not.toHaveBeenCalled()
  })

  it('navigates to sign-in when unauthenticated', async () => {
    const user = userEvent.setup()
    authState.isAuthenticated = false
    renderHeaderActions()

    await user.click(screen.getByRole('link', { name: i18n.t('header.signInToYourAccount') }))

    expect(screen.getByLabelText('Current path')).toHaveTextContent('/login')
  })
})

describe('HeaderActions notification bell', () => {
  beforeEach(() => {
    authState.isAuthenticated = true
  })

  it('shows the notification bell with unread count', () => {
    renderHeaderActions(
      {},
      { unreadCount: 3, notifications: [], markAsRead: vi.fn(), markAllAsRead: vi.fn(), loading: false }
    )

    const bellLink = screen.getByRole('link', { name: `${i18n.t('header.notifications')}, 3 ${i18n.t('header.notificationsUnread')}` })
    expect(bellLink).toBeInTheDocument()
    expect(bellLink).toHaveClass('notifications-button')
    // Check that the bell icon is present (SVG with lucide-bell class)
    const bellIcon = bellLink.querySelector('svg.lucide-bell')
    expect(bellIcon).toBeInTheDocument()
  })

  it('shows the notification bell without badge when unread count is 0', () => {
    renderHeaderActions(
      {},
      { unreadCount: 0, notifications: [], markAsRead: vi.fn(), markAllAsRead: vi.fn(), loading: false }
    )

    const bellLink = screen.getByRole('link', { name: i18n.t('header.notifications') })
    expect(bellLink).toBeInTheDocument()
    expect(bellLink).not.toHaveTextContent(',')
    // Check that the bell icon is present (SVG with lucide-bell class)
    const bellIcon = bellLink.querySelector('svg.lucide-bell')
    expect(bellIcon).toBeInTheDocument()
  })

  it('shows the notification bell in French when language is switched to French', () => {
    // Switch to French
    i18n.changeLanguage('fr')
    renderHeaderActions(
      {},
      { unreadCount: 3, notifications: [], markAsRead: vi.fn(), markAllAsRead: vi.fn(), loading: false }
    )

    const bellLink = screen.getByRole('link', { name: `${i18n.t('header.notifications')}, 3 ${i18n.t('header.notificationsUnread')}` })
    expect(bellLink).toBeInTheDocument()
    expect(bellLink).toHaveClass('notifications-button')
    // Check that the bell icon is present (SVG with lucide-bell class)
    const bellIcon = bellLink.querySelector('svg.lucide-bell')
    expect(bellIcon).toBeInTheDocument()
  })

  it('updates the unread count when the context changes', async () => {
    const { rerender } = renderHeaderActions(
      {},
      { unreadCount: 2, notifications: [], markAsRead: vi.fn(), markAllAsRead: vi.fn(), loading: false }
    )

    // Initially, should show 2 unread
    expect(
      screen.getByRole('link', { name: `${i18n.t('header.notifications')}, 2 ${i18n.t('header.notificationsUnread')}` })
    ).toBeInTheDocument()

    // Re-render with new context value
    rerender(
      <MemoryRouter>
        <NotificationProvider value={{ unreadCount: 1, notifications: [], markAsRead: vi.fn(), markAllAsRead: vi.fn(), loading: false }}>
          <CurrencyProvider>
            <HeaderActions />
          </CurrencyProvider>
          <LocationDisplay />
        </NotificationProvider>
      </MemoryRouter>
    )

    // Now should show 1 unread
    expect(
      screen.getByRole('link', { name: `${i18n.t('header.notifications')}, 1 ${i18n.t('header.notificationsUnread')}` })
    ).toBeInTheDocument()
    // And the 2 unread label should be gone
    expect(
      screen.queryByRole('link', { name: `${i18n.t('header.notifications')}, 2 ${i18n.t('header.notificationsUnread')}` })
    ).not.toBeInTheDocument()
  })
})