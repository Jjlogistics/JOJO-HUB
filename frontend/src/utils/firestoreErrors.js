const firestoreErrorMessages = {
  'firestore/not-configured':
    'Saved profiles and addresses are not available yet. Please contact support.',
  'firestore/no-user': 'Please sign in again to continue.',
  'firestore/no-address': 'Please select an address to continue.',
  'firestore/validation': 'Please check the highlighted fields and try again.',
  'firestore/not-found': 'This record could not be found. It may have been removed.',
  'failed-precondition':
    'Saved information is unavailable at the moment. Please contact support.',
  'permission-denied':
    "Your account wasn't allowed to save this information. Please contact support if the problem continues.",
  unauthenticated: 'Your session has expired. Please sign in again.',
  unavailable: 'Network error. Check your connection and try again.',
  'deadline-exceeded': 'Network error. Check your connection and try again.',
  'network-request-failed': 'Network error. Check your connection and try again.',
  'resource-exhausted': 'Too many requests. Please try again later.',
  cancelled: 'The request was cancelled. Please try again.',
}

export function getFirestoreErrorMessage(error) {
  const code = error?.code || error?.message
  if (code && firestoreErrorMessages[code]) {
    return firestoreErrorMessages[code]
  }
  return 'Something went wrong while saving your information. Please try again.'
}

export function createFirestoreError(code) {
  const error = new Error(code)
  error.code = code
  return error
}
