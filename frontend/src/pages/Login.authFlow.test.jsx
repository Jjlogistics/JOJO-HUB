import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../context/AuthProvider'
import Login from './Login'

const signInService = vi.hoisted(() => vi.fn())
const sendVerification = vi.hoisted(() => vi.fn())
const refreshCurrentUser = vi.hoisted(() => vi.fn())

// Mock only the auth service boundary — where the Firebase
// SDK is called. Everything above it (the login page, the
// auth hook, and the real AuthProvider) runs as in the app.
vi.mock('../services/authService', () => ({
  signIn: signInService,
  signInWithGoogle: vi.fn(),
  sendVerification,
  refreshCurrentUser,
  subscribeToAuthState: (onStateChanged) => {
    onStateChanged(null)
    return () => {}
  },
}))

// Builds an error with the same shape the Firebase SDK
// rejects with: an Error instance carrying a `code`.
function firebaseError(code, message) {
  return Object.assign(new Error(message), { code })
}

const CREDENTIAL_MESSAGE =
  'Incorrect email or password. Please check your details and try again.'

describe('Login sign-in error flow through the real AuthProvider', () => {
  beforeEach(() => {
    signInService.mockReset()
    sendVerification.mockReset()
    refreshCurrentUser.mockReset()
  })

  it('maps the Firebase invalid-credential error from a wrong password', async () => {
    const user = userEvent.setup()
    // The project has Email Enumeration Protection enabled,
    // so the SDK rejects a wrong password with
    // auth/invalid-credential (not auth/wrong-password).
    signInService.mockRejectedValue(
      firebaseError(
        'auth/invalid-credential',
        'The supplied auth credential is incorrect, malformed or has expired.',
      ),
    )

    render(
      <MemoryRouter>
        <AuthProvider>
          <Login />
        </AuthProvider>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/Email Address/), 'user@example.com')
    await user.type(screen.getByLabelText(/^Password/), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        CREDENTIAL_MESSAGE,
      )
    })
    // The generic fallback must not be shown.
    expect(screen.getByRole('alert')).not.toHaveTextContent(
      'Something went wrong',
    )
    // The loading indicator stopped after the failed attempt.
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeEnabled()
    expect(
      screen.queryByRole('button', { name: 'Signing in…' }),
    ).not.toBeInTheDocument()
  })

  it('maps a network failure from the Firebase boundary', async () => {
    const user = userEvent.setup()
    signInService.mockRejectedValue(
      firebaseError(
        'auth/network-request-failed',
        'A network error (such as timeout, interrupted connection or unreachable host) has occurred.',
      ),
    )

    render(
      <MemoryRouter>
        <AuthProvider>
          <Login />
        </AuthProvider>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/Email Address/), 'user@example.com')
    await user.type(screen.getByLabelText(/^Password/), 'some-password')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Unable to connect. Please check your internet connection and try again.',
      )
    })
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeEnabled()
  })

  it('keeps the friendly fallback for unexpected Firebase errors', async () => {
    const user = userEvent.setup()
    signInService.mockRejectedValue(
      firebaseError('auth/quota-exceeded', 'QUOTA_EXCEEDED'),
    )

    render(
      <MemoryRouter>
        <AuthProvider>
          <Login />
        </AuthProvider>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/Email Address/), 'user@example.com')
    await user.type(screen.getByLabelText(/^Password/), 'some-password')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Something went wrong. Please try again.',
      )
    })
    // Raw Firebase details are never exposed.
    expect(screen.getByRole('alert')).not.toHaveTextContent('QUOTA_EXCEEDED')
  })
})
