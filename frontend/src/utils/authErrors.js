const authErrorMessages = {
  INVALID_CREDENTIALS: 'Incorrect email or password. Please check your details and try again.',
  EMAIL_NOT_VERIFIED: 'Verify your email address before signing in.',
  AUTHENTICATION_FAILED: 'Your session has expired. Please sign in again.',
  INVALID_EMAIL: 'Please enter a valid email address.',
  EMAIL_ALREADY_EXISTS: 'An account with this email already exists. Please sign in instead.',
  EMAIL_DELIVERY_UNAVAILABLE: 'Email verification is not configured. Please contact support.',
  VERIFICATION_EMAIL_SEND_FAILED: 'Your account was created, but the verification email could not be sent. Sign in to request another email.',
  INVALID_OR_EXPIRED_VERIFICATION_TOKEN: 'This verification link is invalid or has expired. Request another email from the sign-in page.',
  PASSWORD_TOO_WEAK: 'Choose a stronger password and try again.',
  TOO_MANY_REQUESTS: 'Too many sign-in attempts. Please wait before trying again.',
  NETWORK_ERROR: 'Unable to connect. Please check your internet connection and try again.',
}

const authErrorTranslationKeys = {
  INVALID_CREDENTIALS: 'auth.invalidCredentials',
  EMAIL_NOT_VERIFIED: 'auth.emailNotVerified',
  INVALID_EMAIL: 'auth.emailInvalid',
  EMAIL_ALREADY_EXISTS: 'auth.emailExists',
  EMAIL_DELIVERY_UNAVAILABLE: 'auth.emailDeliveryUnavailable',
  VERIFICATION_EMAIL_SEND_FAILED: 'auth.verificationEmailSendFailed',
  INVALID_OR_EXPIRED_VERIFICATION_TOKEN: 'auth.verificationLinkInvalid',
  PASSWORD_TOO_WEAK: 'auth.weakPassword',
  TOO_MANY_REQUESTS: 'auth.tooManyAttempts',
  NETWORK_ERROR: 'auth.networkError',
}

export function getAuthErrorMessage(error, translate) {
  const code = error?.code || error?.message
  const translationKey = authErrorTranslationKeys[code]
  if (translationKey && typeof translate === 'function') {
    return translate(translationKey)
  }
  if (authErrorMessages[code]) return authErrorMessages[code]
  if (error?.type === 'validation' && typeof error.message === 'string' && error.message.trim()) {
    return error.message
  }
  return 'Something went wrong. Please try again.'
}
