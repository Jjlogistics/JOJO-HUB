import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { AppProvider } from './context/AppProvider'
import { AuthProvider } from './context/AuthProvider'
import { CurrencyProvider } from './context/CurrencyProvider'

// Mock only the auth service boundary — where the Firebase
// SDK is called — so the authentication-gate test does not
// depend on live Firebase Auth. The real AuthProvider and
// RequireAuth still run as in the app.
vi.mock('./services/authService', () => ({
  subscribeToAuthState: (onStateChanged) => {
    onStateChanged(null)
    return () => {}
  },
  signIn: vi.fn(),
  signUp: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOut: vi.fn(),
  sendPasswordReset: vi.fn(),
  sendVerification: vi.fn(),
  refreshCurrentUser: vi.fn(),
}))

function renderApp(route) {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[route]}>
        <AppProvider>
          <AuthProvider>
            <CurrencyProvider>
              <App />
            </CurrencyProvider>
          </AuthProvider>
        </AppProvider>
      </MemoryRouter>
    </HelmetProvider>,
  )
}

describe('App routing', () => {
  it('shows the not-found page for unknown routes', async () => {
    renderApp('/this-route-does-not-exist')
    expect(
      await screen.findByRole('heading', { name: /page not found/i }),
    ).toBeInTheDocument()
  })

  it('does not redirect unknown routes silently to the homepage', async () => {
    renderApp('/no-such-page')
    expect(
      await screen.findByRole('heading', { name: /page not found/i }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: /find something special/i }),
    ).not.toBeInTheDocument()
  })

  it('lazy-loads the shop route and renders its products', async () => {
    renderApp('/shop')
    expect(
      await screen.findByRole('link', {
        name: 'View Classic Rose Bouquet',
      }, { timeout: 3000 }),
    ).toBeInTheDocument()
  })

  it('keeps the account route behind the authentication gate', async () => {
    renderApp('/account')
    expect(
      await screen.findByRole('heading', { name: /sign in required/i }),
    ).toBeInTheDocument()
  })

  it('resolves the terms route linked from the signup form', async () => {
    renderApp('/terms')
    expect(
      await screen.findByRole('heading', { name: /terms & conditions/i }),
    ).toBeInTheDocument()
  })
})
