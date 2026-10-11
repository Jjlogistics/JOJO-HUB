const authErrorMessages = {
  'auth/invalid-email': 'Please enter a valid email address.',
  // The Firebase SDK throws this code for a wrong password or
  // an unregistered email when Email Enumeration Protection is
  // enabled on the project (the server's INVALID_LOGIN_CREDENTIALS
  // error is remapped to auth/invalid-credential by the SDK).
  'auth/invalid-credential':
    'Incorrect email or password. Please check your details and try again.',
  'auth/invalid-login-credentials':
    'Incorrect email or password. Please check your details and try again.',
  'auth/user-not-found':
    'Incorrect email or password. Please check your details and try again.',
  'auth/wrong-password':
    'Incorrect email or password. Please check your details and try again.',
  'auth/email-already-in-use':
    'An account with this email already exists. Please sign in instead.',
  'auth/weak-password': 'Password should be at least 6 characters.',
  'auth/operation-not-allowed':
    'This sign-in method is disabled for the Firebase project this site is using. Check Authentication > Sign-in method in Firebase Console and confirm the site is connected to the intended project.',
  'auth/invalid-api-key':
    'Firebase authentication could not connect to its project. Check the Firebase configuration for this deployment.',
  'auth/unauthorized-domain':
    'This website domain is not authorized for Firebase sign-in. Add the current domain under Authentication > Settings > Authorized domains in Firebase Console.',
  'auth/user-disabled':
    'This account has been disabled. Please contact support.',
  'auth/popup-closed-by-user': 'Google sign-in was cancelled.',
  'auth/popup-blocked':
    'The Google sign-in popup was blocked. Allow popups and try again.',
  'auth/network-request-failed':
    'Unable to connect. Please check your internet connection and try again.',
  'auth/timeout':
    'Unable to connect. Please check your internet connection and try again.',
  'auth/too-many-requests':
    'Too many sign-in attempts. Please wait before trying again.',
  'auth/requires-recent-login':
    'Please sign in again to continue.',
  'auth/not-configured':
    "Sign-in isn't configured yet. Add all VITE_FIREBASE_* values to the frontend .env file, then restart the app.",
  'auth/no-current-user':
    'Please sign in again to continue.',
  'auth/expired-action-code':
    'This verification link has expired or has already been used.',
  'auth/invalid-action-code':
    'This verification link is invalid.',
}

export function getAuthErrorMessage(error) {
  const code = error?.code || error?.message
  if (code && authErrorMessages[code]) {
    return authErrorMessages[code]
  }
  return 'Something went wrong. Please try again.'
}