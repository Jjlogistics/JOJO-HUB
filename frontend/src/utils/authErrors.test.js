import { describe, expect, it, vi } from 'vitest'
import { getAuthErrorMessage } from './authErrors'

describe('getAuthErrorMessage', () => {
  it('maps backend credential failures to a non-enumerating message', () => {
    expect(getAuthErrorMessage({ code: 'INVALID_CREDENTIALS' }))
      .toBe('Incorrect email or password. Please check your details and try again.')
  })

  it('translates known backend validation and network errors', () => {
    const translate = vi.fn((key) => `translated:${key}`)
    expect(getAuthErrorMessage({ code: 'INVALID_EMAIL' }, translate))
      .toBe('translated:auth.emailInvalid')
    expect(getAuthErrorMessage({ code: 'NETWORK_ERROR' }, translate))
      .toBe('translated:auth.networkError')
  })

  it('shows safe backend validation messages and actionable duplicate-email feedback', () => {
    expect(getAuthErrorMessage({
      type: 'validation',
      code: 'EMAIL_REQUIRED',
      message: 'Email is required.',
    })).toBe('Email is required.')
    expect(getAuthErrorMessage({ code: 'EMAIL_ALREADY_EXISTS' }))
      .toBe('An account with this email already exists. Please sign in instead.')
    expect(getAuthErrorMessage({ code: 'EMAIL_NOT_VERIFIED' }))
      .toBe('Verify your email address before signing in.')
  })

  it('uses a friendly fallback without exposing unexpected server details', () => {
    expect(getAuthErrorMessage(new Error('private server detail')))
      .toBe('Something went wrong. Please try again.')
    expect(getAuthErrorMessage(undefined))
      .toBe('Something went wrong. Please try again.')
  })
})
