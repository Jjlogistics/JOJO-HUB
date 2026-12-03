import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AccountLayout from './AccountLayout'

const navigate = vi.hoisted(() => vi.fn())
const signOut = vi.hoisted(() => vi.fn())

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useNavigate: () => navigate,
  }
})

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    loading: false,
    user: { uid: 'user-1', email: 'user@example.com' },
    signOut,
  }),
}))

describe('AccountLayout sign out', () => {
  beforeEach(() => {
    navigate.mockClear()
    signOut.mockReset()
  })

  it('renders a sign out button in the account sidebar', () => {
    render(
      <MemoryRouter>
        <AccountLayout />
      </MemoryRouter>,
    )
    expect(
      screen.getByRole('button', { name: 'Sign out' }),
    ).toBeInTheDocument()
  })

  it('exposes implemented destinations and marks only the exact overview route active', () => {
    render(
      <MemoryRouter initialEntries={['/account']}>
        <AccountLayout />
      </MemoryRouter>,
    )

    const navigation = screen.getByRole('navigation', { name: 'Account navigation' })
    expect(within(navigation).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
    expect(within(navigation).getByRole('link', { name: 'Wishlist' })).toHaveAttribute('href', '/wishlist')
    expect(within(navigation).getByRole('link', { name: 'My Orders' })).toHaveAttribute('href', '/account/orders')
    expect(within(navigation).getByRole('link', { name: 'Saved Addresses' })).toHaveAttribute('href', '/account/addresses')
    expect(within(navigation).getByRole('link', { name: 'Account Settings' })).toHaveAttribute('href', '/account/settings')
    expect(within(navigation).queryByRole('link', { name: 'Reviews' })).not.toBeInTheDocument()
    expect(within(navigation).getByRole('link', { name: 'Wishlist' })).not.toHaveAttribute('aria-current', 'page')
    expect(within(navigation).getByRole('link', { name: 'My Orders' })).not.toHaveAttribute('aria-current', 'page')
  })

  it('opens the compact navigation and closes it with Escape', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/account/orders']}>
        <AccountLayout />
      </MemoryRouter>,
    )

    const toggle = screen.getByRole('button', { name: 'Open account navigation' })
    await user.click(toggle)

    const drawer = screen.getByRole('dialog', { name: 'Account navigation' })
    expect(drawer).toBeInTheDocument()
    expect(within(drawer).getByRole('link', { name: 'My Orders' })).toHaveAttribute('aria-current', 'page')

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog', { name: 'Account navigation' })).not.toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('closes the compact navigation after selecting a destination', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/account']}>
        <AccountLayout />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Open account navigation' }))
    const drawer = screen.getByRole('dialog', { name: 'Account navigation' })
    await user.click(within(drawer).getByRole('link', { name: 'My Orders' }))

    expect(screen.queryByRole('dialog', { name: 'Account navigation' })).not.toBeInTheDocument()
  })

  it('clears the authenticated session and redirects to the homepage', async () => {
    const user = userEvent.setup()
    signOut.mockResolvedValue(undefined)

    render(
      <MemoryRouter>
        <AccountLayout />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(signOut).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith('/', { replace: true })
  })

  it('prevents duplicate submissions and shows progress while signing out', async () => {
    const user = userEvent.setup()
    let resolveSignOut
    signOut.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSignOut = resolve
        }),
    )

    render(
      <MemoryRouter>
        <AccountLayout />
      </MemoryRouter>,
    )

    const button = screen.getByRole('button', { name: 'Sign out' })
    await user.click(button)
    await user.click(button)

    expect(signOut).toHaveBeenCalledTimes(1)
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('button', { name: 'Signing out…' })).toBeInTheDocument()

    resolveSignOut(undefined)
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/', { replace: true }))
  })

  it('shows an error and keeps the account page when sign out fails', async () => {
    const user = userEvent.setup()
    signOut.mockRejectedValue({ code: 'NETWORK_ERROR' })

    render(
      <MemoryRouter>
        <AccountLayout />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(signOut).toHaveBeenCalledTimes(1)
    expect(navigate).not.toHaveBeenCalled()
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Unable to connect')
    expect(
      screen.getByRole('button', { name: 'Sign out' }),
    ).toBeEnabled()
  })
})
