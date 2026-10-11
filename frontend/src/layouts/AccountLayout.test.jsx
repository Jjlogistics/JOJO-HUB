import { render, screen, waitFor } from '@testing-library/react'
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

  it('calls Firebase signOut and redirects to the homepage', async () => {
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
    signOut.mockRejectedValue({ code: 'auth/network-request-failed' })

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
