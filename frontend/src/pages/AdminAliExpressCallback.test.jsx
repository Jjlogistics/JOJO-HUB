import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../context/authContext'
import { handleOAuthCallback } from '../services/aliExpressService'
import AdminAliExpressCallback from './AdminAliExpressCallback'

vi.mock('../services/aliExpressService', () => ({
  setIdTokenGetter: vi.fn(),
  handleOAuthCallback: vi.fn(),
}))

const AUTH = { isAuthenticated: true, loading: false, getFirebaseIdToken: async () => 'id-token' }
const STATE_KEY = 'jojo_aliexpress_oauth_state'

function renderCallback(entry) {
  return render(
    <HelmetProvider>
      <AuthContext.Provider value={AUTH}>
        <MemoryRouter initialEntries={[entry]}>
          <AdminAliExpressCallback />
        </MemoryRouter>
      </AuthContext.Provider>
    </HelmetProvider>,
  )
}

describe('AdminAliExpress OAuth callback', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
  })

  it('completes the connection when the returned state matches', async () => {
    sessionStorage.setItem(STATE_KEY, 'state-123')
    handleOAuthCallback.mockResolvedValue({ connected: true })
    renderCallback('/admin/aliexpress/callback?code=auth-code&state=state-123')
    expect(await screen.findByRole('heading', { name: /connected/i })).toBeInTheDocument()
    expect(handleOAuthCallback).toHaveBeenCalledWith({ code: 'auth-code', state: 'state-123' })
    expect(sessionStorage.getItem(STATE_KEY)).toBeNull()
  })

  it('rejects a state mismatch without calling the backend', async () => {
    sessionStorage.setItem(STATE_KEY, 'different-state')
    renderCallback('/admin/aliexpress/callback?code=auth-code&state=state-123')
    expect(await screen.findByRole('heading', { name: /connection failed/i })).toBeInTheDocument()
    expect(handleOAuthCallback).not.toHaveBeenCalled()
  })

  it('reports a missing authorization code', async () => {
    sessionStorage.setItem(STATE_KEY, 'state-123')
    renderCallback('/admin/aliexpress/callback?state=state-123')
    expect(await screen.findByRole('heading', { name: /connection failed/i })).toBeInTheDocument()
    expect(handleOAuthCallback).not.toHaveBeenCalled()
  })
})