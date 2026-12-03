import { render, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi, beforeEach, beforeAll } from 'vitest'
import i18n from '../../i18n'
import AliExpressCallback from './AliExpressCallback.jsx'

let permissions = ['suppliers:read', 'suppliers:write']
let isAdminAuthenticated = true
let adminLoading = false

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    isAdminAuthenticated,
    adminLoading,
    admin: { email: 'admin@test.com', role: 'ADMIN' },
    hasAdminPermission: (perm) => permissions.includes(perm),
  }),
}))

vi.mock('../../services/adminService', () => ({
  handleAliExpressCallback: vi.fn(),
}))

let currentSearchParams = ''

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useSearchParams: () => [new URLSearchParams(currentSearchParams), vi.fn()],
  }
})

import { handleAliExpressCallback } from '../../services/adminService'

beforeAll(async () => {
  vi.stubGlobal('import.meta', { env: { VITE_API_BASE_URL: '' } })
  await i18n.changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  mockNavigate.mockReset()
  currentSearchParams = ''
  permissions = ['suppliers:read', 'suppliers:write']
  isAdminAuthenticated = true
  adminLoading = false
})

function renderCallback({ searchParams = '' } = {}) {
  currentSearchParams = searchParams
  return render(
    <MemoryRouter initialEntries={[`/admin/aliexpress/callback?${searchParams}`]}>
      <AliExpressCallback />
    </MemoryRouter>
  )
}

describe('AliExpressCallback', () => {
  it('successful callback redirects to suppliers page', async () => {
    handleAliExpressCallback.mockResolvedValue({
      data: { success: true, expiresAt: '2026-12-01T12:00:00.000Z', refreshExpiresAt: '2027-01-01T12:00:00.000Z' }
    })

    renderCallback({ searchParams: 'code=auth-code-123&state=valid-state-456' })

    await waitFor(() => expect(screen.getByText('AliExpress Connected')).toBeInTheDocument())
    await waitFor(() => expect(screen.getByText('Go to Suppliers')).toBeInTheDocument())

    const button = screen.getByRole('button', { name: 'Go to Suppliers' })
    await userEvent.click(button)

    expect(mockNavigate).toHaveBeenCalledWith('/admin/suppliers', { replace: true })
  })

  it('missing code and state shows error', async () => {
    renderCallback({ searchParams: '' })

    await waitFor(() => expect(screen.getByText('Missing authorization code and state from AliExpress.')).toBeInTheDocument())
    expect(screen.getByText('Error code: MISSING_PARAMETERS')).toBeInTheDocument()
  })

  it('missing code only shows error', async () => {
    renderCallback({ searchParams: 'state=valid-state-456' })

    await waitFor(() => expect(screen.getByText('Missing authorization code from AliExpress.')).toBeInTheDocument())
    expect(screen.getByText('Error code: MISSING_CODE')).toBeInTheDocument()
  })

  it('missing state only shows error', async () => {
    renderCallback({ searchParams: 'code=auth-code-123' })

    await waitFor(() => expect(screen.getByText('Missing OAuth state from AliExpress.')).toBeInTheDocument())
    expect(screen.getByText('Error code: MISSING_STATE')).toBeInTheDocument()
  })

  it('backend INVALID_STATE rejection shows error', async () => {
    const error = new Error('Invalid state')
    error.code = 'INVALID_STATE'
    error.status = 400
    handleAliExpressCallback.mockRejectedValue(error)

    renderCallback({ searchParams: 'code=auth-code-123&state=valid-state-456' })

    await waitFor(() => expect(screen.getByText('Invalid or expired OAuth state. Please start the connection process again.')).toBeInTheDocument())
    expect(screen.getByText('Error code: INVALID_STATE')).toBeInTheDocument()
  })

  it('backend ALIEXPRESS_NOT_CONFIGURED rejection shows error', async () => {
    const error = new Error('Not configured')
    error.code = 'ALIEXPRESS_NOT_CONFIGURED'
    error.status = 500
    handleAliExpressCallback.mockRejectedValue(error)

    renderCallback({ searchParams: 'code=auth-code-123&state=valid-state-456' })

    await waitFor(() => expect(screen.getByText('AliExpress integration is not configured on the server.')).toBeInTheDocument())
    expect(screen.getByText('Error code: ALIEXPRESS_NOT_CONFIGURED')).toBeInTheDocument()
  })

  it('backend TOKEN_EXCHANGE_FAILED rejection shows error', async () => {
    const error = new Error('Token exchange failed')
    error.code = 'TOKEN_EXCHANGE_FAILED'
    error.status = 502
    handleAliExpressCallback.mockRejectedValue(error)

    renderCallback({ searchParams: 'code=auth-code-123&state=valid-state-456' })

    await waitFor(() => expect(screen.getByText('Failed to exchange authorization code for tokens.')).toBeInTheDocument())
    expect(screen.getByText('Error code: TOKEN_EXCHANGE_FAILED')).toBeInTheDocument()
  })

  it('backend 401 rejection shows unauthorized error', async () => {
    const error = new Error('Unauthorized')
    error.status = 401
    handleAliExpressCallback.mockRejectedValue(error)

    renderCallback({ searchParams: 'code=auth-code-123&state=valid-state-456' })

    await waitFor(() => expect(screen.getByText('Administrator session expired. Please sign in again.')).toBeInTheDocument())
    expect(screen.getByText('Error code: UNAUTHORIZED')).toBeInTheDocument()
  })

  it('backend 403 rejection shows forbidden error', async () => {
    const error = new Error('Forbidden')
    error.status = 403
    handleAliExpressCallback.mockRejectedValue(error)

    renderCallback({ searchParams: 'code=auth-code-123&state=valid-state-456' })

    await waitFor(() => expect(screen.getByText('You do not have permission to connect AliExpress.')).toBeInTheDocument())
    expect(screen.getByText('Error code: FORBIDDEN')).toBeInTheDocument()
  })

  it('duplicate callback prevention - second render does not call API again', async () => {
    handleAliExpressCallback.mockResolvedValue({
      data: { success: true, expiresAt: '2026-12-01T12:00:00.000Z', refreshExpiresAt: '2027-01-01T12:00:00.000Z' }
    })

    const { rerender } = renderCallback({ searchParams: 'code=auth-code-123&state=valid-state-456' })

    await waitFor(() => expect(screen.getByText('AliExpress Connected')).toBeInTheDocument())

    expect(handleAliExpressCallback).toHaveBeenCalledTimes(1)

    rerender(
      <MemoryRouter initialEntries={['/admin/aliexpress/callback?code=auth-code-123&state=valid-state-456']}>
        <AliExpressCallback />
      </MemoryRouter>
    )

    await act(async () => { await new Promise(r => setTimeout(r, 50)) })

    expect(handleAliExpressCallback).toHaveBeenCalledTimes(1)
  })

  it('user without suppliers:write permission sees forbidden', async () => {
    permissions = ['suppliers:read']

    renderCallback({ searchParams: 'code=auth-code-123&state=valid-state-456' })

    await waitFor(() => expect(screen.getByText('Administrator access with suppliers:read permission is required.')).toBeInTheDocument())
    expect(screen.getByText('Error code: FORBIDDEN')).toBeInTheDocument()
  })

  it('unauthenticated user redirects to login', async () => {
    isAdminAuthenticated = false

    renderCallback({ searchParams: 'code=auth-code-123&state=valid-state-456' })

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/admin/login', { replace: true }))
  })
})