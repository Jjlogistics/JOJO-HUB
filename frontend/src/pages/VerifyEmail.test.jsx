import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import VerifyEmail from './VerifyEmail'

const verifyEmail = vi.hoisted(() => vi.fn())

vi.mock('../services/newAuthService', () => ({
  newAuthService: { verifyEmail },
}))

describe('VerifyEmail', () => {
  beforeEach(() => {
    verifyEmail.mockReset()
  })

  it('requires an explicit action before consuming the verification token', async () => {
    verifyEmail.mockResolvedValue({ verified: true })
    render(
      <MemoryRouter initialEntries={['/verify-email?token=verification-token']}>
        <Routes>
          <Route path="/verify-email" element={<VerifyEmail />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(verifyEmail).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Verify email address' }))
    await waitFor(() => {
      expect(verifyEmail).toHaveBeenCalledWith('verification-token')
      expect(screen.getByRole('status')).toHaveTextContent(
        'Your email is verified. You can now sign in.',
      )
    })
  })

  it('does not make a verification request when the link has no token', () => {
    render(
      <MemoryRouter initialEntries={['/verify-email']}>
        <Routes>
          <Route path="/verify-email" element={<VerifyEmail />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('alert')).toHaveTextContent(
      'This verification link is missing its token.',
    )
    expect(verifyEmail).not.toHaveBeenCalled()
  })
})
