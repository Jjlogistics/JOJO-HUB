import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../context/AuthProvider'
import Login from './Login'

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{location.pathname}</output>
}

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  login: vi.fn(),
  getAdminMe: vi.fn(),
}))

vi.mock('../services/newAuthService', () => ({
  newAuthService: {
    me: mocks.me,
    login: mocks.login,
    register: vi.fn(),
    logout: vi.fn(),
  },
}))

vi.mock('../services/adminService', () => ({
  getAdminMe: mocks.getAdminMe,
}))

describe('Login with the MongoDB/JWT auth provider', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.me.mockResolvedValue({ user: null })
    mocks.getAdminMe.mockResolvedValue({ admin: null })
  })

  it('shows the backend credential error without leaking raw server details', async () => {
    const user = userEvent.setup()
    mocks.login.mockRejectedValue(Object.assign(new Error('Invalid credentials.'), {
      code: 'INVALID_CREDENTIALS',
    }))

    render(<MemoryRouter initialEntries={['/login']}><AuthProvider><Login /><LocationProbe /></AuthProvider></MemoryRouter>)
    await user.type(screen.getByLabelText(/Email Address/), 'user@example.com')
    await user.type(screen.getByLabelText(/^Password/), 'incorrect')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Incorrect email or password. Please check your details and try again.',
    )
    expect(mocks.login).toHaveBeenCalledWith({ email: 'user@example.com', password: 'incorrect' })
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeEnabled()
  })

  it('routes successful JWT login to the account page', async () => {
    const user = userEvent.setup()
    mocks.login.mockResolvedValue({ user: { id: 'customer-1', uid: 'customer-1' } })

    render(<MemoryRouter initialEntries={['/login']}><AuthProvider><Login /><LocationProbe /></AuthProvider></MemoryRouter>)
    await user.type(screen.getByLabelText(/Email Address/), 'user@example.com')
    await user.type(screen.getByLabelText(/^Password/), 'correct-password')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/account'))
  })
})
