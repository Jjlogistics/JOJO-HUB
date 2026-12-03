import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './authContext'
import { newAuthService } from '../services/newAuthService'
import * as adminService from '../services/adminService'

export function NewAuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [admin, setAdmin] = useState(null)
  const [adminLoading, setAdminLoading] = useState(true)
  const [adminError, setAdminError] = useState(null)

  useEffect(() => {
    let active = true
    newAuthService.me()
      .then((data) => { if (active) setUser(data.user || null) })
      .catch(() => { if (active) setUser(null) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    adminService.getAdminMe()
      .then((data) => { if (active) setAdmin(data.admin || null) })
      .catch(() => { if (active) setAdmin(null) })
      .finally(() => { if (active) setAdminLoading(false) })
    return () => { active = false }
  }, [])

  const signIn = useCallback(async (email, password) => {
    const data = await newAuthService.login({ email, password })
    setUser(data.user)
    return { user: data.user }
  }, [])

  const signUp = useCallback(async (email, password, profile = {}) => {
    const data = await newAuthService.register({ email, password, ...profile })
    return data
  }, [])

  const resendVerification = useCallback((email) => {
    return newAuthService.resendVerification(email)
  }, [])

  const signOut = useCallback(async () => {
    await newAuthService.logout()
    setUser(null)
  }, [])

  const adminSignIn = useCallback(async (email, password) => {
    setAdminLoading(true)
    setAdminError(null)
    try {
      const data = await adminService.adminLogin(email, password)
      setAdmin(data.admin)
      return data.admin
    } catch (error) {
      setAdmin(null)
      setAdminError(error.message || 'Administrator sign-in failed.')
      throw error
    } finally {
      setAdminLoading(false)
    }
  }, [])

  const adminSignOut = useCallback(async () => {
    try {
      await adminService.adminLogout()
    } finally {
      setAdmin(null)
    }
  }, [])

  const hasAdminPermission = useCallback((permission) => {
    return Boolean(admin?.permissions?.includes(permission))
  }, [admin])
  const isSuperAdmin = useCallback(() => admin?.role === 'SUPER_ADMIN', [admin])

  const value = useMemo(() => ({
    user,
    loading,
    isAuthenticated: Boolean(user),
    admin,
    adminLoading,
    adminError,
    isAdminAuthenticated: Boolean(admin),
    hasAdminPermission,
    isSuperAdmin,
    catalogAdmin: false,
    claimsLoading: false,
    signIn,
    signUp,
    resendVerification,
    signOut,
    adminSignIn,
    adminSignOut,
    sendPasswordReset: async () => {
      throw new Error('Password reset is not configured.')
    },
    refreshAuthUser: async () => {
      const data = await newAuthService.me()
      setUser(data.user || null)
      return data.user
    },
  }), [
    user, loading, admin, adminLoading, adminError, hasAdminPermission, isSuperAdmin,
    signIn, signUp, resendVerification, signOut, adminSignIn, adminSignOut,
  ])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
