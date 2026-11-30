import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './authContext'
import * as authService from '../services/authService'
import { setIdTokenGetter } from '../services/aliExpressService'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [catalogClaim, setCatalogClaim] = useState(null)
  // Reload() mutates the Firebase user in place; bumping this state
  // triggers a re-render so consumers re-read fields like emailVerified.
  const [, setUserVersion] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = authService.subscribeToAuthState(
      (firebaseUser) => {
        setUser(firebaseUser || null)
        setLoading(false)
      },
    )
    return unsubscribe
  }, [])

  useEffect(() => {
    let active = true
    if (!user) {
      return undefined
    }

    Promise.resolve().then(() => user.getIdTokenResult()).then((token) => {
      if (active) setCatalogClaim({ uid: user.uid, isAdmin: token.claims.catalogAdmin === true })
    }).catch(() => {
      if (active) setCatalogClaim({ uid: user.uid, isAdmin: false })
    })

    if (active && user) {
      setIdTokenGetter(() => user.getIdToken())
    }

    return () => { active = false }
  }, [user])

  const claimsLoading = Boolean(user && catalogClaim?.uid !== user.uid)
  const catalogAdmin = Boolean(user && catalogClaim?.uid === user.uid && catalogClaim.isAdmin)

  const signIn = useCallback((email, password) => {
    return authService.signIn(email, password)
  }, [])

  const signUp = useCallback((email, password) => {
    return authService.signUp(email, password)
  }, [])

  const signInWithGoogle = useCallback(() => {
    return authService.signInWithGoogle()
  }, [])

  const signOut = useCallback(() => {
    return authService.signOut()
  }, [])

  const sendPasswordReset = useCallback((email) => {
    return authService.sendPasswordReset(email)
  }, [])

  const sendEmailVerification = useCallback(() => {
    return authService.sendVerification()
  }, [])

  const refreshAuthUser = useCallback(async () => {
    const currentUser = await authService.refreshCurrentUser()
    setUser(currentUser)
    setUserVersion((version) => version + 1)
    return currentUser
  }, [])

  const isEmailVerified = Boolean(user?.emailVerified)

  const getFirebaseIdToken = useCallback(async () => {
  if (!user) return null
  return user.getIdToken()
}, [user])

const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      isEmailVerified,
      catalogAdmin,
      claimsLoading,
      getFirebaseIdToken,
      signIn,
      signUp,
      signInWithGoogle,
      signOut,
      sendPasswordReset,
      sendEmailVerification,
      refreshAuthUser,
    }),
    [
      user,
      loading,
      isEmailVerified,
      catalogAdmin,
      claimsLoading,
      getFirebaseIdToken,
      signIn,
      signUp,
      signInWithGoogle,
      signOut,
      sendPasswordReset,
      sendEmailVerification,
      refreshAuthUser,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
