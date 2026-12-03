import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Login from './Login'

const navigate = vi.hoisted(() => vi.fn())
const signIn = vi.hoisted(() => vi.fn())
const resendVerification = vi.hoisted(() => vi.fn())

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useNavigate: () => navigate,
    useSearchParams: () => [new URLSearchParams()],
  }
})

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    isAuthenticated: false,
    signIn,
    resendVerification,
  }),
}))

const CREDENTIAL_ERROR =
  'Incorrect email or password. Please check your details and try again.'
const CONNECTION_ERROR =
  'Unable to connect. Please check your internet connection and try again.'

async function signInWith(user, email, password) {
  await user.type(screen.getByLabelText(/Email Address/), email)
  await user.type(screen.getByLabelText(/^Password/), password)
  await user.click(screen.getByRole('button', { name: 'Sign In' }))
}

describe('Login error handling', () => {
  beforeEach(() => {
    navigate.mockClear()
    signIn.mockReset()
    resendVerification.mockReset()
  })

  it('shows the shared credential error for an incorrect password', async () => {
    const user = userEvent.setup()
    signIn.mockRejectedValue({ code: 'INVALID_CREDENTIALS' })

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'user@example.com', 'wrong-password')

    expect(signIn).toHaveBeenCalledWith('user@example.com', 'wrong-password')
    expect(screen.getByRole('alert')).toHaveTextContent(CREDENTIAL_ERROR)
  })

  it('shows the same credential error for an unregistered email', async () => {
    const user = userEvent.setup()
    signIn.mockRejectedValue({ code: 'INVALID_CREDENTIALS' })

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'missing@example.com', 'some-password')

    expect(screen.getByRole('alert')).toHaveTextContent(CREDENTIAL_ERROR)
  })

  it('shows the same credential error for invalid login credentials', async () => {
    const user = userEvent.setup()
    signIn.mockRejectedValue({ code: 'INVALID_CREDENTIALS' })

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'user@example.com', 'some-password')

    expect(screen.getByRole('alert')).toHaveTextContent(CREDENTIAL_ERROR)
  })

  it('shows the shared credential error for invalid credentials', async () => {
    const user = userEvent.setup()
    signIn.mockRejectedValue(Object.assign(new Error('Invalid credentials.'), {
      code: 'INVALID_CREDENTIALS',
    }))

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'user@example.com', 'wrong-password')

    expect(screen.getByRole('alert')).toHaveTextContent(CREDENTIAL_ERROR)
    expect(screen.getByRole('alert')).not.toHaveTextContent(
      'Something went wrong',
    )
  })

  it('asks for a valid email address when the format is invalid', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'not-an-email', 'some-password')

    // Local validation catches the format before the API is called.
    expect(signIn).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please enter a valid email address.',
    )
  })

  it('asks for missing email and password when fields are empty', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    expect(signIn).not.toHaveBeenCalled()
    expect(screen.getByText('Email address is required.')).toBeInTheDocument()
    expect(screen.getByText('Password is required.')).toBeInTheDocument()
  })

  it('shows a connection error for network failures', async () => {
    const user = userEvent.setup()
    signIn.mockRejectedValue({ code: 'NETWORK_ERROR' })

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'user@example.com', 'some-password')

    expect(screen.getByRole('alert')).toHaveTextContent(CONNECTION_ERROR)
  })

  it('asks the user to wait after too many attempts', async () => {
    const user = userEvent.setup()
    signIn.mockRejectedValue({ code: 'TOO_MANY_REQUESTS' })

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'user@example.com', 'some-password')

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Too many sign-in attempts. Please wait before trying again.',
    )
  })

  it('shows a friendly fallback for unexpected errors without raw details', async () => {
    const user = userEvent.setup()
    signIn.mockRejectedValue(new Error('Unexpected API failure'))

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'user@example.com', 'some-password')

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong. Please try again.')
    expect(alert).not.toHaveTextContent('Unexpected API failure')
  })

  it('offers verification-email resend after an unverified login attempt', async () => {
    const user = userEvent.setup()
    signIn.mockRejectedValue({ code: 'EMAIL_NOT_VERIFIED' })
    resendVerification.mockResolvedValue({})

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'user@example.com', 'correct-password')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Verify your email address before signing in.',
    )

    await user.click(screen.getByRole('button', { name: 'Resend verification email' }))
    await waitFor(() => {
      expect(resendVerification).toHaveBeenCalledWith('user@example.com')
      expect(screen.getByRole('status')).toHaveTextContent(
        'If an unverified account exists, we will attempt to send a verification link. If it does not arrive, try again later or contact support.',
      )
    })
  })

  it('stops the loading indicator after a failed sign-in', async () => {
    const user = userEvent.setup()
    signIn.mockRejectedValue({ code: 'INVALID_CREDENTIALS' })

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'user@example.com', 'some-password')

    const submit = screen.getByRole('button', { name: 'Sign In' })
    expect(submit).toBeEnabled()
    expect(submit).not.toHaveTextContent('Signing in…')
  })

  it('shows the loading indicator while signing in', async () => {
    const user = userEvent.setup()
    let resolveSignIn
    signIn.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSignIn = resolve
        }),
    )

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/Email Address/), 'user@example.com')
    await user.type(screen.getByLabelText(/^Password/), 'some-password')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    const submit = screen.getByRole('button', { name: 'Signing in…' })
    expect(submit).toBeDisabled()

    resolveSignIn({
      user: {
        id: 'customer-1',
        uid: 'customer-1',
      },
    })
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/account', { replace: true }))
  })

  it('allows a verified MongoDB account to sign in', async () => {
    const user = userEvent.setup()
    signIn.mockResolvedValue({
      user: {
        id: 'customer-1',
        uid: 'customer-1',
      },
    })

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'user@example.com', 'some-password')

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/account', { replace: true }))
  })
})
