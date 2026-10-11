import { useCallback, useEffect, useState } from 'react'
import * as addressService from '../services/addressService'
import { getFirestoreErrorMessage } from '../utils/firestoreErrors'
import { useAuth } from './useAuth'

export function useSavedAddresses() {
  const { user } = useAuth()
  const uid = user?.uid

  const [addresses, setAddresses] = useState([])
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState(null)
  const [isPending, setIsPending] = useState(false)

  // Reset load state when the signed-in user changes. Adjusting
  // state during render (instead of synchronously inside the
  // effect) keeps the fetch effect free of cascading updates.
  const [lastUid, setLastUid] = useState(uid)
  if (uid !== lastUid) {
    setLastUid(uid)
    setAddresses([])
    setStatus(uid ? 'loading' : 'idle')
    setError(null)
  }

  useEffect(() => {
    if (!uid) return undefined

    let cancelled = false

    addressService
      .listAddresses(uid)
      .then((list) => {
        if (cancelled) return
        setAddresses(list)
        setStatus('ready')
      })
      .catch((loadError) => {
        if (cancelled) return
        setError(getFirestoreErrorMessage(loadError))
        setStatus('error')
      })

    return () => {
      cancelled = true
    }
  }, [uid])

  const refresh = useCallback(async () => {
    if (!uid) return []
    const list = await addressService.listAddresses(uid)
    setAddresses(list)
    setStatus('ready')
    setError(null)
    return list
  }, [uid])

  const runMutation = useCallback(
    async (operation) => {
      if (!uid) {
        throw createNoUserError()
      }
      setIsPending(true)
      try {
        const result = await operation()
        // Re-read from Firestore so the UI only reflects confirmed writes.
        const list = await addressService.listAddresses(uid)
        setAddresses(list)
        setStatus('ready')
        return result
      } finally {
        setIsPending(false)
      }
    },
    [uid],
  )

  const addAddress = useCallback(
    (input) => runMutation(() => addressService.addAddress(uid, input)),
    [runMutation, uid],
  )

  const updateAddress = useCallback(
    (addressId, input) =>
      runMutation(() => addressService.updateAddress(uid, addressId, input)),
    [runMutation, uid],
  )

  const removeAddress = useCallback(
    (addressId) =>
      runMutation(() => addressService.deleteAddress(uid, addressId)),
    [runMutation, uid],
  )

  const setDefaultAddress = useCallback(
    (addressId) =>
      runMutation(() => addressService.setDefaultAddress(uid, addressId)),
    [runMutation, uid],
  )

  return {
    addresses,
    status,
    error,
    isPending,
    refresh,
    addAddress,
    updateAddress,
    removeAddress,
    setDefaultAddress,
  }
}

function createNoUserError() {
  const error = new Error('firestore/no-user')
  error.code = 'firestore/no-user'
  return error
}
