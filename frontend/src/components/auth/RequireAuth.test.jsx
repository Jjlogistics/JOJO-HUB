import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import RequireAuth from './RequireAuth'

const useAuth = vi.hoisted(() => vi.fn())
vi.mock('../../hooks/useAuth', () => ({ useAuth }))

vi.mock('react-router-dom', () => ({
  Link: ({ children, to }) => <a href={to}>{children}</a>,
  useLocation: () => ({ pathname: '/account', search: '' }),
}))

describe('RequireAuth customer profile gating', () => {
  it('shows manual-review conflicts and does not offer unsafe automatic retry', () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      loading: false,
      customerProfileError: {
        code: 'CUSTOMER_IDENTITY_CONFLICT',
        message: 'This account cannot be linked automatically. Please contact support.',
      },
    })
    render(<RequireAuth><p>Protected content</p></RequireAuth>)

    expect(screen.getByRole('alert').textContent)
      .toContain('This account cannot be linked automatically')
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
    expect(screen.queryByText('Protected content')).toBeNull()
  })

  it('offers retry for temporary profile service failures', () => {
    const refreshCustomerProfile = vi.fn()
    useAuth.mockReturnValue({
      isAuthenticated: true,
      loading: false,
      customerProfileError: {
        code: 'CUSTOMER_PROFILE_UNAVAILABLE',
        message: 'Customer profile is temporarily unavailable.',
      },
      refreshCustomerProfile,
    })
    render(<RequireAuth><p>Protected content</p></RequireAuth>)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(refreshCustomerProfile).toHaveBeenCalledOnce()
  })
})
