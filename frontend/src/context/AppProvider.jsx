import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AppContext } from './appContext'
import { AuthContext } from './authContext'
import {
  buildCartLineKey,
  loadCart,
  loadWishlist,
  loadCartMergeJournal,
  saveCart,
  saveWishlist,
  saveCartMergeJournal,
  clearCartMergeJournal,
} from '../services/appService'
import * as cartApi from '../services/cartApiService'
import { mergeGuestCartIntoServer, cartConfigKey } from '../utils/cartMerge'
import { products } from '../data/products'
import { getCatalogAvailability } from '../data/catalogConfig'

const MAX_QUANTITY = 99

function normalizeLine(line) {
  if (!line || typeof line !== 'object') return null
  const lineId = typeof line.lineId === 'string' && line.lineId ? line.lineId : (typeof line.key === 'string' ? line.key : null)
  const productId = typeof line.productId === 'string' ? line.productId : null
  if (!productId && !lineId) return null
  return {
    ...line,
    key: lineId || line.key || buildCartLineKey(line),
    lineId: lineId || undefined,
    productId: productId || '',
    productSlug: typeof line.slug === 'string' ? line.slug : (typeof line.productSlug === 'string' ? line.productSlug : ''),
    productName: typeof line.name === 'string' ? line.name : (typeof line.productName === 'string' ? line.productName : ''),
    image: typeof line.image === 'string' ? line.image : line.image ?? null,
    quantity: Number.isSafeInteger(line.quantity) && line.quantity > 0 ? Math.min(MAX_QUANTITY, line.quantity) : 1,
    selectedVariants: line.selectedVariants && typeof line.selectedVariants === 'object' && !Array.isArray(line.selectedVariants) ? line.selectedVariants : {},
    personalization: line.personalization && typeof line.personalization === 'object' && !Array.isArray(line.personalization) ? line.personalization : {},
    currency: line.currency === 'NGN' ? 'NGN' : (line.currency || 'NGN'),
  }
}

function toDisplayCart(serverCart) {
  const items = Array.isArray(serverCart?.items) ? serverCart.items.map(normalizeLine).filter(Boolean) : []
  const unavailableItems = Array.isArray(serverCart?.unavailableItems) ? serverCart.unavailableItems.map(normalizeLine).filter(Boolean) : []
  return {
    items,
    unavailableItems,
    revision: Number.isSafeInteger(serverCart?.revision) ? serverCart.revision : 0,
    itemCount: Number.isSafeInteger(serverCart?.itemCount) ? serverCart.itemCount : items.filter((i) => i.purchasable !== false).reduce((sum, i) => sum + i.quantity, 0),
    subtotalKobo: Number.isSafeInteger(serverCart?.subtotalKobo) ? serverCart.subtotalKobo : 0,
    currency: 'NGN',
  }
}

function emptyServerCart() {
  return toDisplayCart({ items: [], unavailableItems: [], revision: 0, itemCount: 0, subtotalKobo: 0, currency: 'NGN' })
}

function isConflictError(error) {
  return error?.status === 409 || error?.code === 'CART_UPDATE_CONFLICT' || error?.code === 'CART_LINE_AMBIGUOUS'
}

export function AppProvider({ children }) {
  const auth = useContext(AuthContext)
  const user = auth?.user || null
  const isAuthenticated = Boolean(auth?.isAuthenticated)
  const authLoading = Boolean(auth?.loading)
  const serverCartEnabled = isAuthenticated && typeof user?.uid === 'string' && user.uid.length > 0

  const [guestCartItems, setGuestCartItems] = useState(() => (loadCart() || []).map(normalizeLine).filter(Boolean))
  const [serverCart, setServerCart] = useState(emptyServerCart)
  const [cartLoading, setCartLoading] = useState(false)
  const [cartError, setCartError] = useState(null)
  const [cartNotice, setCartNotice] = useState(null)
  const [wishlistIds, setWishlistIds] = useState(loadWishlist)

  const mergedGuestForUidRef = useRef(null)
  const mergeInFlightRef = useRef(null)
  const cartOpQueueRef = useRef(Promise.resolve())
  const latestServerCartRef = useRef(serverCart)
  const activeUidRef = useRef(null)
  useEffect(() => {
    latestServerCartRef.current = serverCart
  }, [serverCart])
  useEffect(() => {
    activeUidRef.current = serverCartEnabled ? user.uid : null
  }, [serverCartEnabled, user?.uid])

  const runCartOp = useCallback((operation) => {
    const run = cartOpQueueRef.current.then(operation, operation)
    cartOpQueueRef.current = run.catch(() => {})
    return run
  }, [])

  const loadServerCart = useCallback(async ({ silent = false } = {}) => {
    if (!serverCartEnabled) return emptyServerCart()
    if (!silent) setCartLoading(true)
    try {
      const cart = toDisplayCart(await cartApi.getCart())
      setServerCart(cart)
      setCartError(null)
      return cart
    } catch (error) {
      setCartError(error?.code || 'CART_LOAD_FAILED')
      throw error
    } finally {
      if (!silent) setCartLoading(false)
    }
  }, [serverCartEnabled])

  useEffect(() => {
    if (serverCartEnabled) return
    if (!authLoading && !isAuthenticated) {
      // Signed out: server cart state is cleared locally; server cart remains owned by that account.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset local cart state on auth transition
      setServerCart(emptyServerCart())
    }
     
    setCartError(null)
    setCartNotice(null)
  }, [serverCartEnabled, authLoading, isAuthenticated])

  useEffect(() => {
    if (!serverCartEnabled) return
    let active = true
    const uid = user.uid
    async function sync() {
      setCartLoading(true)
      setCartError(null)
      try {
        let mergeAppliedThisSync = false
        if (mergedGuestForUidRef.current !== uid) {
          if (!mergeInFlightRef.current) {
            const guestSnapshot = loadCart() || []
            mergeInFlightRef.current = (async () => {
              const result = await mergeGuestCartIntoServer({
                uid,
                guestItems: guestSnapshot,
                mergeServerCart: (items, operationId) => cartApi.mergeCart(items, operationId),
                loadServerCart: () => cartApi.getCart(),
                loadJournal: loadCartMergeJournal,
                saveJournal: saveCartMergeJournal,
                clearJournal: clearCartMergeJournal,
              })
              if (!active) return
              // Account isolation: never apply merge results/state to a different authenticated user.
              if (activeUidRef.current !== uid) return
              if ((result.failed?.length || 0) === 0) {
                saveCart([])
                setGuestCartItems([])
                mergedGuestForUidRef.current = uid
                mergeAppliedThisSync = true
                if ((result.applied || 0) > 0 || (result.skipped?.length || 0) > 0 || (result.unmerged?.length || 0) > 0) {
                  setCartNotice({ type: 'merge', applied: result.applied || 0, skipped: (result.skipped?.length || 0) + (result.unmerged?.length || 0), resolvedUnknown: result.resolvedUnknown || 0 })
                }
              } else {
                // Preserve guest data for affected/remaining items; never overwrite authenticated cart contents.
                const unresolvedKeys = new Set((result.failed || []).map((f) => cartConfigKey(f.productId, f.selectedVariants, f.personalization)))
                const remainingGuest = guestSnapshot.filter((line) => {
                  const key = cartConfigKey(line.productId || line.productSlug, line.selectedVariants, line.personalization)
                  return unresolvedKeys.has(key)
                })
                saveCart(remainingGuest)
                setGuestCartItems((remainingGuest || []).map(normalizeLine).filter(Boolean))
                setCartNotice({ type: 'merge-partial', applied: result.applied || 0, failed: result.failed, resolvedUnknown: result.resolvedUnknown || 0 })
              }
              if (activeUidRef.current !== uid) return
              if (result.cart) setServerCart(toDisplayCart(result.cart))
            })().finally(() => { mergeInFlightRef.current = null })
          }
          await mergeInFlightRef.current
        }
        if (mergedGuestForUidRef.current !== uid) {
          if (active && activeUidRef.current === uid) {
            const cart = toDisplayCart(await cartApi.getCart())
            if (active && activeUidRef.current === uid) setServerCart(cart)
          }
        } else if (!mergeAppliedThisSync && active && activeUidRef.current === uid) {
          const cart = toDisplayCart(await cartApi.getCart())
          if (active && activeUidRef.current === uid) setServerCart(cart)
        }
      } catch (error) {
        if (active) {
          setCartError(error?.code || 'CART_SYNC_FAILED')
          setCartNotice({ type: 'sync-error', message: error?.message || 'Could not sync your cart.' })
        }
      } finally {
        if (active) setCartLoading(false)
      }
    }
    sync()
    return () => { active = false }
  }, [serverCartEnabled, user?.uid])

  const addToCart = useCallback((item) => {
    if (!serverCartEnabled) {
      const product = products.find((candidate) => candidate.id === item.productId || candidate.slug === item.productSlug)
      if (product && getCatalogAvailability(product)?.status === 'out-of-stock') return Promise.resolve({ ok: false, reason: 'out-of-stock' })
      if (product && (product.variants || []).some((variant) => {
        const selected = item.selectedVariants?.[variant.name]
        if (selected === undefined) return false
        const option = (variant.options || []).find((entry) => typeof entry === 'string'
          ? entry === selected
          : entry.id === selected || entry.value === selected || entry.label === selected)
        return option && typeof option === 'object' && option.available === false
      })) return Promise.resolve({ ok: false, reason: 'unavailable-option' })

      setGuestCartItems((prev) => {
        const key = item.key || buildCartLineKey(item)
        const existingIndex = prev.findIndex((line) => (line.key || buildCartLineKey(line)) === key)
        const guestLine = normalizeLine({
          ...item,
          key,
          productSlug: item.productSlug || item.slug || '',
          productName: item.productName || item.name || '',
          image: item.image ?? null,
        })
        const next = existingIndex >= 0
          ? prev.map((line, index) => index === existingIndex
            ? { ...line, quantity: Math.min(MAX_QUANTITY, line.quantity + (item.quantity || 1)) }
            : line)
          : [...prev, guestLine].filter(Boolean)
        saveCart(next)
        return next
      })
      return Promise.resolve({ ok: true, mode: 'guest' })
    }

    return runCartOp(async () => {
      try {
        const cart = toDisplayCart(await cartApi.addCartItem({
          productId: item.productId || item.productSlug,
          quantity: item.quantity || 1,
          selectedVariants: item.selectedVariants || {},
          personalization: item.personalization || {},
        }))
        setServerCart(cart)
        setCartError(null)
        return { ok: true, cart, mode: 'server' }
      } catch (error) {
        if (isConflictError(error)) {
          try { setServerCart(toDisplayCart(await cartApi.getCart())) } catch { /* keep previous */ }
        }
        setCartError(error?.code || 'CART_ADD_FAILED')
        return { ok: false, error, status: error?.status, code: error?.code, message: error?.message }
      }
    })
  }, [serverCartEnabled, runCartOp])

  const updateCartQuantity = useCallback((lineId, quantity) => {
    const safeQuantity = Math.min(MAX_QUANTITY, Math.max(1, Math.floor(Number(quantity)) || 1))
    if (!serverCartEnabled) {
      setGuestCartItems((prev) => {
        const next = prev.map((line) => (line.key === lineId || line.lineId === lineId) ? { ...line, quantity: safeQuantity } : line)
        saveCart(next)
        return next
      })
      return Promise.resolve({ ok: true, mode: 'guest' })
    }
    return runCartOp(async () => {
      try {
        const cart = toDisplayCart(await cartApi.updateCartItem(lineId, safeQuantity))
        setServerCart(cart)
        setCartError(null)
        return { ok: true, cart }
      } catch (error) {
        if (isConflictError(error)) {
          try { setServerCart(toDisplayCart(await cartApi.getCart())) } catch { /* keep previous */ }
        }
        setCartError(error?.code || 'CART_UPDATE_FAILED')
        return { ok: false, error, status: error?.status, code: error?.code, message: error?.message }
      }
    })
  }, [serverCartEnabled, runCartOp])

  const removeFromCart = useCallback((lineId) => {
    if (!serverCartEnabled) {
      setGuestCartItems((prev) => {
        const next = prev.filter((line) => line.key !== lineId && line.lineId !== lineId)
        saveCart(next)
        return next
      })
      return Promise.resolve({ ok: true, mode: 'guest' })
    }
    return runCartOp(async () => {
      try {
        const cart = toDisplayCart(await cartApi.removeCartItem(lineId))
        setServerCart(cart)
        setCartError(null)
        return { ok: true, cart }
      } catch (error) {
        if (isConflictError(error)) {
          try { setServerCart(toDisplayCart(await cartApi.getCart())) } catch { /* keep previous */ }
        }
        setCartError(error?.code || 'CART_REMOVE_FAILED')
        return { ok: false, error, status: error?.status, code: error?.code, message: error?.message }
      }
    })
  }, [serverCartEnabled, runCartOp])

  const clearCart = useCallback(() => {
    if (!serverCartEnabled) {
      setGuestCartItems([])
      saveCart([])
      return Promise.resolve({ ok: true, mode: 'guest' })
    }
    return runCartOp(async () => {
      try {
        const cart = toDisplayCart(await cartApi.clearCart())
        setServerCart(cart)
        setCartError(null)
        return { ok: true, cart }
      } catch (error) {
        setCartError(error?.code || 'CART_CLEAR_FAILED')
        return { ok: false, error, status: error?.status, code: error?.code }
      }
    })
  }, [serverCartEnabled, runCartOp])

  const refreshCart = useCallback(async () => {
    if (!serverCartEnabled) return { ok: true, mode: 'guest', items: guestCartItems }
    try {
      const cart = await loadServerCart()
      return { ok: true, cart }
    } catch (error) {
      return { ok: false, error }
    }
  }, [serverCartEnabled, guestCartItems, loadServerCart])

  const toggleWishlist = useCallback((productId) => {
    setWishlistIds((prev) => {
      if (typeof productId !== 'string' || !productId) return prev
      const normalized = productId.trim()
      if (!normalized) return prev
      const next = prev.includes(normalized)
        ? prev.filter((id) => id !== normalized)
        : [...prev.filter((id) => typeof id === 'string'), normalized]
      const unique = []
      const seen = new Set()
      for (const id of next) {
        const keyId = typeof id === 'string' ? id.trim() : id
        if (typeof keyId === 'string' && keyId && !seen.has(keyId)) {
          seen.add(keyId)
          unique.push(keyId)
        }
      }
      saveWishlist(unique)
      return unique
    })
  }, [])

  const addToWishlist = useCallback((productId) => {
    setWishlistIds((prev) => {
      if (typeof productId !== 'string' || !productId) return prev
      const normalized = productId.trim()
      if (!normalized || prev.includes(normalized)) return prev
      const next = [...prev.filter((id) => typeof id === 'string'), normalized]
      const unique = []
      const seen = new Set()
      for (const id of next) {
        const keyId = typeof id === 'string' ? id.trim() : id
        if (typeof keyId === 'string' && keyId && !seen.has(keyId)) {
          seen.add(keyId)
          unique.push(keyId)
        }
      }
      saveWishlist(unique)
      return unique
    })
  }, [])

  const cartItems = serverCartEnabled ? serverCart.items : guestCartItems
  const cartCount = serverCartEnabled ? serverCart.itemCount : guestCartItems.reduce((total, item) => total + (item.quantity || 0), 0)

  const value = useMemo(() => {
    const catalogProductIds = new Set(products.map((p) => p.id))
    const displayableWishlistIds = Array.isArray(wishlistIds)
      ? wishlistIds.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim()).filter((id) => catalogProductIds.has(id))
      : []
    const uniqueDisplayable = []
    const seen = new Set()
    for (const id of displayableWishlistIds) {
      if (!seen.has(id)) { seen.add(id); uniqueDisplayable.push(id) }
    }

    return {
      cartItems,
      cartCount,
      cart: serverCartEnabled ? serverCart : { items: guestCartItems, unavailableItems: [], itemCount: cartCount, subtotalKobo: null, revision: 0, currency: 'NGN' },
      cartLoading,
      cartError,
      cartNotice,
      clearCartNotice: () => setCartNotice(null),
      isServerCart: serverCartEnabled,
      refreshCart,
      wishlistIds: Array.isArray(wishlistIds) ? wishlistIds.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim()) : [],
      wishlistCount: uniqueDisplayable.length,
      displayableWishlistIds: uniqueDisplayable,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      toggleWishlist,
      addToWishlist,
      isWishlisted: (productId) => {
        if (typeof productId !== 'string') return false
        const normalized = productId.trim()
        return Array.isArray(wishlistIds) && wishlistIds.some((id) => typeof id === 'string' && id.trim() === normalized)
      },
    }
  }, [
    cartItems, cartCount, serverCartEnabled, serverCart, guestCartItems, cartLoading, cartError, cartNotice,
    wishlistIds, addToCart, updateCartQuantity, removeFromCart, clearCart, refreshCart, toggleWishlist, addToWishlist,
  ])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
