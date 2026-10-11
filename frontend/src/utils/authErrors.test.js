import { describe, expect, it } from 'vitest'
import { getAuthErrorMessage } from './authErrors'

const CREDENTIAL_MESSAGE =
  'Incorrect email or password. Please check your details and try again.'

// Builds an error with the same shape the Firebase SDK rejects
// with: an Error instance carrying a `code` property.
function firebaseError(code, message) {
  return Object.assign(new Error(message), { code })
}

describe('getAuthErrorMessage', () => {
  it('maps the invalid-credential code the Firebase SDK throws', () => {
    // Email Enumeration Protection: the SDK remaps the server's
    // INVALID_LOGIN_CREDENTIALS error to auth/invalid-credential.
    expect(getAuthErrorMessage({ code: 'auth/invalid-credential' })).toBe(
      CREDENTIAL_MESSAGE,
    )
  })

  it('maps wrong password and unknown email to the shared message', () => {
    expect(getAuthErrorMessage({ code: 'auth/wrong-password' })).toBe(
      CREDENTIAL_MESSAGE,
    )
    expect(getAuthErrorMessage({ code: 'auth/user-not-found' })).toBe(
      CREDENTIAL_MESSAGE,
    )
  })

  it('reads the code from a FirebaseError-shaped Error instance', () => {
    const error = firebaseError(
      'auth/wrong-password',
      'The password is invalid or the user does not have a password.',
    )
    expect(getAuthErrorMessage(error)).toBe(CREDENTIAL_MESSAGE)
  })

  it('maps network failures to the connection message', () => {
    expect(
      getAuthErrorMessage({ code: 'auth/network-request-failed' }),
    ).toBe(
      'Unable to connect. Please check your internet connection and try again.',
    )
  })

  it('falls back to a friendly message for unexpected errors', () => {
    expect(getAuthErrorMessage({ code: 'auth/quota-exceeded' })).toBe(
      'Something went wrong. Please try again.',
    )
    expect(getAuthErrorMessage(new Error('boom'))).toBe(
      'Something went wrong. Please try again.',
    )
    expect(getAuthErrorMessage(undefined)).toBe(
      'Something went wrong. Please try again.',
    )
  })
})
