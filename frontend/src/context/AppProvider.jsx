import { useCallback, useMemo, useState } from 'react'
import { AppContext } from './appContext'
import {
  buildCartLineKey,
  loadCart,
  loadWishlist,
  saveCart,
  saveWishlist,
} from '../services/appService'

export function AppProvider({ children }) {
  const [cartItems, setCartItems] = useState(loadCart)
  const [wishlistIds, setWishlistIds] = useState(loadWishlist)

  const addToCart = useCallback((item) => {
    setCartItems((prev) => {
      const key = item.key || buildCartLineKey(item)
      const existingIndex = prev.findIndex((line) => line.key === key)
      const next =
        existingIndex >= 0
          ? prev.map((line, index) =>
              index === existingIndex
                ? { ...line, quantity: line.quantity + (item.quantity || 1) }
                : line,
            )
          : [...prev, { ...item, key }]
      saveCart(next)
      return next
    })
  }, [])

  const updateCartQuantity = useCallback((key, quantity) => {
    const safeQuantity = Math.max(1, Math.floor(quantity) || 1)
    setCartItems((prev) => {
      const next = prev.map((line) =>
        line.key === key ? { ...line, quantity: safeQuantity } : line,
      )
      saveCart(next)
      return next
    })
  }, [])

  const removeFromCart = useCallback((key) => {
    setCartItems((prev) => {
      const next = prev.filter((line) => line.key !== key)
      saveCart(next)
      return next
    })
  }, [])

  const toggleWishlist = useCallback((productId) => {
    setWishlistIds((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
      saveWishlist(next)
      return next
    })
  }, [])

  const addToWishlist = useCallback((productId) => {
    setWishlistIds((prev) => {
      if (prev.includes(productId)) return prev
      const next = [...prev, productId]
      saveWishlist(next)
      return next
    })
  }, [])

  const value = useMemo(
    () => ({
      cartItems,
      cartCount: cartItems.reduce((total, item) => total + item.quantity, 0),
      wishlistIds,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      toggleWishlist,
      addToWishlist,
      isWishlisted: (productId) => wishlistIds.includes(productId),
    }),
    [
      cartItems,
      wishlistIds,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      toggleWishlist,
      addToWishlist,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}