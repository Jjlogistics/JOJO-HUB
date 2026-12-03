import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { AppProvider } from './context/AppProvider'
import { AuthProvider } from './context/AuthProvider'
import { CurrencyProvider } from './context/CurrencyProvider'

const { authFixture, getProfile } = vi.hoisted(() => ({
  authFixture: { user: null },
  getProfile: vi.fn(),
}))

vi.mock('./services/newAuthService', () => ({
  newAuthService: {
    me: () => Promise.resolve({ user: authFixture.user }),
    register: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
  },
}))

vi.mock('./services/adminService', () => ({
  getAdminMe: () => Promise.resolve({ admin: null }),
  adminLogin: vi.fn(),
  adminLogout: vi.fn(),
}))

vi.mock('./services/profileService', () => ({
  getProfile,
  createProfile: vi.fn(),
  updateProfile: vi.fn(),
}))

function renderApp(route, user = null) {
  authFixture.user = user
  getProfile.mockResolvedValue(null)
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
      await screen.findByRole(
        'heading',
        { name: /page not found/i },
        { timeout: 10000 },
      ),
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
        name: /Gold Pendant Necklace/,
      }, { timeout: 10000 }),
    ).toBeInTheDocument()
  })

  it('keeps the account route behind the authentication gate', async () => {
    renderApp('/account')
    expect(
      await screen.findByRole('heading', { name: /sign in required/i }),
    ).toBeInTheDocument()
  })

  it('opens the existing dashboard directly for an authenticated session', async () => {
    renderApp('/account', {
      uid: 'customer-1',
      id: 'customer-1',
      displayName: 'Amara Okafor',
      email: 'amara@example.com',
    })

    expect(await screen.findByRole(
      'heading',
      { name: 'Dashboard', level: 1 },
      { timeout: 10000 },
    )).toBeInTheDocument()
  })

  it('resolves the terms route linked from the signup form', async () => {
    renderApp('/terms')
    expect(
      await screen.findByRole('heading', { name: /terms & conditions/i }),
    ).toBeInTheDocument()
  })
})
