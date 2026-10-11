import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Login from './Login'

const navigate = vi.hoisted(() => vi.fn())
const signIn = vi.hoisted(() => vi.fn())
const signInWithGoogle = vi.hoisted(() => vi.fn())
const sendEmailVerification = vi.hoisted(() => vi.fn())
const refreshAuthUser = vi.hoisted(() => vi.fn())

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
    signInWithGoogle,
    sendEmailVerification,
    refreshAuthUser,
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
    signInWithGoogle.mockReset()
    sendEmailVerification.mockReset()
    refreshAuthUser.mockReset()
  })

  it('shows the shared credential error for an incorrect password', async () => {
    const user = userEvent.setup()
    signIn.mockRejectedValue({ code: 'auth/wrong-password' })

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
    signIn.mockRejectedValue({ code: 'auth/user-not-found' })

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
    signIn.mockRejectedValue({ code: 'auth/invalid-login-credentials' })

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'user@example.com', 'some-password')

    expect(screen.getByRole('alert')).toHaveTextContent(CREDENTIAL_ERROR)
  })

  it('shows the shared credential error for the SDK invalid-credential code', async () => {
    const user = userEvent.setup()
    // Email Enumeration Protection makes the Firebase SDK
    // reject with auth/invalid-credential for a wrong
    // password or an unregistered email.
    signIn.mockRejectedValue(
      Object.assign(
        new Error(
          'The supplied auth credential is incorrect, malformed or has expired.',
        ),
        { code: 'auth/invalid-credential' },
      ),
    )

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

    // Local validation catches the format before Firebase is called.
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
    signIn.mockRejectedValue({ code: 'auth/network-request-failed' })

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
    signIn.mockRejectedValue({ code: 'auth/too-many-requests' })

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
    signIn.mockRejectedValue(new Error('Unexpected Firebase failure'))

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'user@example.com', 'some-password')

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong. Please try again.')
    expect(alert).not.toHaveTextContent('Unexpected Firebase failure')
  })

  it('stops the loading indicator after a failed sign-in', async () => {
    const user = userEvent.setup()
    signIn.mockRejectedValue({ code: 'auth/wrong-password' })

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
        emailVerified: true,
        providerData: [{ providerId: 'password' }],
      },
    })
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/account', { replace: true }))
  })

  it('explains that the email must be verified and offers to resend', async () => {
    const user = userEvent.setup()
    signIn.mockResolvedValue({
      user: {
        emailVerified: false,
        providerData: [{ providerId: 'password' }],
      },
    })

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    )

    await signInWith(user, 'user@example.com', 'some-password')

    expect(
      screen.getByRole('heading', { name: /Verify your email address/ }),
    ).toBeInTheDocument()
    expect(screen.getByText(/must be verified|verify your email address before continuing/i)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Resend verification email' }),
    ).toBeInTheDocument()
  })
})
