const apiErrorMessages = {
  AUTHENTICATION_REQUIRED: 'Please sign in again to continue.',
  ADDRESS_REQUIRED: 'Please select an address to continue.',
  VALIDATION_ERROR: 'Please check the highlighted fields and try again.',
  NOT_FOUND: 'This record could not be found. It may have been removed.',
  'failed-precondition':
    'Saved information is unavailable at the moment. Please contact support.',
  'permission-denied':
    "Your account wasn't allowed to save this information. Please contact support if the problem continues.",
  unauthenticated: 'Your session has expired. Please sign in again.',
  unavailable: 'Network error. Check your connection and try again.',
  'deadline-exceeded': 'Network error. Check your connection and try again.',
  'network-request-failed': 'Network error. Check your connection and try again.',
  'resource-exhausted':
    'You can save up to 15 delivery addresses. Delete an address before saving another.',
  cancelled: 'The request was cancelled. Please try again.',
  unknown: 'Something went wrong while saving your information. Please try again.',
}

const apiErrorKeys = {
  AUTHENTICATION_REQUIRED: 'noUser',
  ADDRESS_REQUIRED: 'noAddress',
  VALIDATION_ERROR: 'validation',
  NOT_FOUND: 'notFound',
  'failed-precondition': 'failedPrecondition',
  'permission-denied': 'permissionDenied',
  unauthenticated: 'unauthenticated',
  unavailable: 'unavailable',
  'deadline-exceeded': 'deadlineExceeded',
  'network-request-failed': 'networkRequestFailed',
  'resource-exhausted': 'resourceExhausted',
  cancelled: 'cancelled',
}

export function getApiErrorMessage(error, t) {
  const code = error?.code || error?.message || ''
  const message = apiErrorMessages[code] || apiErrorMessages.unknown
  if (!t) return message
  return t(`apiErrors.${apiErrorKeys[code] || 'unknown'}`)
}

export function createApiError(code) {
  const error = new Error(code)
  error.code = code
  return error
}
