import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useContext } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from './AuthProvider'
import { AuthContext } from './authContext'

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  getAdminMe: vi.fn(),
  adminLogin: vi.fn(),
  adminLogout: vi.fn(),
}))

vi.mock('../services/newAuthService', () => ({
  newAuthService: {
    me: mocks.me,
    login: mocks.login,
    register: mocks.register,
    logout: mocks.logout,
  },
}))

vi.mock('../services/adminService', () => ({
  getAdminMe: mocks.getAdminMe,
  adminLogin: mocks.adminLogin,
  adminLogout: mocks.adminLogout,
}))

function Probe() {
  const auth = useContext(AuthContext)
  return (
    <>
      <output data-testid="session">{JSON.stringify({
        loading: auth.loading,
        user: auth.user,
        admin: auth.admin,
        adminLoading: auth.adminLoading,
      })}</output>
      <output data-testid="catalog-write">{String(auth.hasAdminPermission('products:write'))}</output>
      <button onClick={() => auth.signIn('person@example.com', 'password')}>Customer login</button>
      <button onClick={() => auth.adminSignIn('admin@example.com', 'password')}>Admin login</button>
    </>
  )
}

describe('MongoDB/JWT AuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.me.mockResolvedValue({ user: null })
    mocks.getAdminMe.mockResolvedValue({ admin: null })
  })

  it('restores customer and admin sessions from the API', async () => {
    mocks.me.mockResolvedValue({ user: { id: 'customer-1', uid: 'customer-1' } })
    mocks.getAdminMe.mockResolvedValue({
      admin: { id: 'admin-1', permissions: ['products:read'] },
    })

    render(<AuthProvider><Probe /></AuthProvider>)

    await waitFor(() => {
      expect(screen.getByTestId('session').textContent).toContain('"id":"customer-1"')
      expect(screen.getByTestId('session').textContent).toContain('"id":"admin-1"')
    })
    expect(mocks.me).toHaveBeenCalledOnce()
    expect(mocks.getAdminMe).toHaveBeenCalledOnce()
  })

  it('updates the customer session after JWT login', async () => {
    mocks.login.mockResolvedValue({ user: { id: 'customer-2', uid: 'customer-2' } })
    render(<AuthProvider><Probe /></AuthProvider>)

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Customer login' })))

    expect(mocks.login).toHaveBeenCalledWith({ email: 'person@example.com', password: 'password' })
    expect(screen.getByTestId('session').textContent).toContain('"id":"customer-2"')
  })

  it('updates the admin session and exposes server-issued permissions', async () => {
    const admin = { id: 'admin-2', permissions: ['products:write'] }
    mocks.adminLogin.mockResolvedValue({ admin })
    render(<AuthProvider><Probe /></AuthProvider>)

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Admin login' })))

    expect(mocks.adminLogin).toHaveBeenCalledWith('admin@example.com', 'password')
    expect(screen.getByTestId('session').textContent).toContain('"id":"admin-2"')
    expect(screen.getByTestId('catalog-write')).toHaveTextContent('true')
  })
})
