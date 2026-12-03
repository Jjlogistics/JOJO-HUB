import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Signup from './Signup'

const signUp = vi.hoisted(() => vi.fn())

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ signUp, isAuthenticated: false }),
}))

vi.mock('../components/common/CountrySelect', () => ({
  default: ({ id, label, value, onChange }) => (
    <div>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Select a country</option>
        <option value="US">United States</option>
      </select>
    </div>
  ),
}))

vi.mock('../utils/phoneValidation', () => ({
  getDialingCode: () => '+1',
  toInternationalPhone: (phone) => phone,
  validatePhoneForCountry: () => null,
}))

async function completeSignupForm(user) {
  await user.type(screen.getByLabelText(/^First Name/), 'Test')
  await user.type(screen.getByLabelText(/^Last Name/), 'Customer')
  await user.selectOptions(screen.getByLabelText('Country'), 'US')
  await user.type(screen.getByLabelText(/^Phone Number/), '2025550198')
  await user.type(screen.getByLabelText(/^Email Address/), 'person@example.com')
  await user.type(screen.getByLabelText(/Password/, { selector: 'input#signup-password' }), 'StrongPassword1!')
  await user.type(screen.getByLabelText(/Confirm Password/), 'StrongPassword1!')
  await user.click(screen.getByLabelText(/I accept the/))
}

describe('Signup', () => {
  beforeEach(() => {
    signUp.mockReset()
  })

  it('shows the specific duplicate-email error returned by the API', async () => {
    const user = userEvent.setup()
    signUp.mockRejectedValue({ code: 'EMAIL_ALREADY_EXISTS' })
    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>,
    )

    await completeSignupForm(user)
    await user.click(screen.getByRole('button', { name: 'Create Account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An account with this email already exists. Please sign in instead.',
    )
    expect(signUp).toHaveBeenCalledWith(
      'person@example.com',
      'StrongPassword1!',
      expect.objectContaining({ firstName: 'Test', lastName: 'Customer' }),
    )
  })

  it('shows verification instructions after successful account creation', async () => {
    const user = userEvent.setup()
    signUp.mockResolvedValue({ verificationRequired: true })
    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>,
    )

    await completeSignupForm(user)
    await user.click(screen.getByRole('button', { name: 'Create Account' }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument()
      expect(screen.getByText('person@example.com')).toBeInTheDocument()
    })
  })

  it('explains when account creation succeeded but verification delivery failed', async () => {
    const user = userEvent.setup()
    signUp.mockRejectedValue({ code: 'VERIFICATION_EMAIL_SEND_FAILED' })
    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>,
    )

    await completeSignupForm(user)
    await user.click(screen.getByRole('button', { name: 'Create Account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your account was created, but the verification email could not be sent.',
    )
  })

  it('warns against duplicate signup when the request times out', async () => {
    const user = userEvent.setup()
    signUp.mockRejectedValue({ code: 'REQUEST_TIMEOUT' })
    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>,
    )

    await completeSignupForm(user)
    await user.click(screen.getByRole('button', { name: 'Create Account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your signup request timed out. Your account may already have been created.',
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Try signing in and requesting a verification email before registering again.',
    )
  })
})
