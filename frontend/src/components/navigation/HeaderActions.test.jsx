import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HeaderActions from './HeaderActions'

const navigate = vi.hoisted(() => vi.fn())
const signOut = vi.hoisted(() => vi.fn())
const authState = vi.hoisted(() => ({ isAuthenticated: true, catalogAdmin: false }))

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
    catalogAdmin: authState.catalogAdmin,
    signOut,
  }),
}))

function renderHeaderActions() {
  return render(
    <MemoryRouter>
      <HeaderActions />
    </MemoryRouter>,
  )
}

describe('HeaderActions sign out', () => {
  beforeEach(() => {
    navigate.mockClear()
    signOut.mockReset()
    authState.isAuthenticated = true
    authState.catalogAdmin = false
  })

  it('shows the sign out button only when authenticated', () => {
    const { rerender } = renderHeaderActions()
    expect(
      screen.getByRole('button', { name: 'Sign out' }),
    ).toBeInTheDocument()

    authState.isAuthenticated = false
    rerender(
      <MemoryRouter>
        <HeaderActions />
      </MemoryRouter>,
    )
    expect(
      screen.queryByRole('button', { name: 'Sign out' }),
    ).not.toBeInTheDocument()
  })

  it('calls Firebase signOut and redirects to the homepage', async () => {
    const user = userEvent.setup()
    signOut.mockResolvedValue(undefined)

    renderHeaderActions()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(signOut).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith('/', { replace: true })
  })

  it('prevents duplicate submissions while signing out', async () => {
    const user = userEvent.setup()
    let resolveSignOut
    signOut.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSignOut = resolve
        }),
    )

    renderHeaderActions()

    const button = screen.getByRole('button', { name: 'Sign out' })
    await user.click(button)
    await user.click(button)

    expect(signOut).toHaveBeenCalledTimes(1)
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toHaveAttribute('aria-label', 'Signing out…')

    resolveSignOut(undefined)
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/', { replace: true }))
  })

  it('shows an error and stays signed in when sign out fails', async () => {
    const user = userEvent.setup()
    signOut.mockRejectedValue({ code: 'auth/network-request-failed' })

    renderHeaderActions()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(signOut).toHaveBeenCalledTimes(1)
    expect(navigate).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to connect')
    expect(
      screen.getByRole('button', { name: 'Sign out' }),
    ).toBeEnabled()
  })
})

describe('HeaderActions admin link', () => {
  beforeEach(() => {
    authState.isAuthenticated = true
    authState.catalogAdmin = false
  })

  it('shows an Admin link to /admin/catalog when catalogAdmin is true', () => {
    authState.catalogAdmin = true
    renderHeaderActions()

    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute(
      'href',
      '/admin/catalog',
    )
  })

  it('hides the Admin link for ordinary customers without the claim', () => {
    authState.catalogAdmin = false
    renderHeaderActions()

    expect(
      screen.queryByRole('link', { name: 'Admin' }),
    ).not.toBeInTheDocument()
  })
})
