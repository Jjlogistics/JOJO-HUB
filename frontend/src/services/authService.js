import {
  applyActionCode,
  checkActionCode,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth'
import { auth, googleProvider, isConfigured } from './firebase'

function assertConfigured() {
  if (!isConfigured || !auth) {
    const error = new Error('auth/not-configured')
    error.code = 'auth/not-configured'
    throw error
  }
}

// The verification link returns the customer to the app's
// dedicated verification page. The URL is derived from the
// current origin — never hardcoded — and the domain must be
// listed under Authentication → Settings → Authorized domains.
function getEmailActionSettings() {
  return {
    url: `${window.location.origin}/verify-email`,
    handleCodeInApp: true,
  }
}

export function signUp(email, password) {
  assertConfigured()
  return createUserWithEmailAndPassword(auth, email, password)
}

export function signIn(email, password) {
  assertConfigured()
  return signInWithEmailAndPassword(auth, email, password)
}

export function signInWithGoogle() {
  assertConfigured()
  return signInWithPopup(auth, googleProvider)
}

export function signOut() {
  assertConfigured()
  return firebaseSignOut(auth)
}

export function sendPasswordReset(email) {
  assertConfigured()
  return sendPasswordResetEmail(auth, email)
}

export function sendVerification() {
  assertConfigured()
  if (!auth.currentUser) {
    const error = new Error('auth/no-current-user')
    error.code = 'auth/no-current-user'
    throw error
  }
  return sendEmailVerification(auth.currentUser, getEmailActionSettings())
}

export function checkEmailActionCode(code) {
  assertConfigured()
  return checkActionCode(auth, code)
}

export function applyEmailActionCode(code) {
  assertConfigured()
  return applyActionCode(auth, code)
}

export async function refreshCurrentUser() {
  assertConfigured()
  if (!auth.currentUser) return null
  await auth.currentUser.reload()
  return auth.currentUser
}

export function subscribeToAuthState(onStateChanged) {
  if (!isConfigured || !auth) {
    onStateChanged(null)
    return () => {}
  }
  return onAuthStateChanged(auth, onStateChanged)
}