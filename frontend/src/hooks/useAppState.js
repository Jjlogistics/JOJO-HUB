import { useContext } from 'react'
import { AppContext } from '../context/appContext'

export function useApp() {
  const context = useContext(AppContext)
  if (!context) {
    throw new Error('useApp must be used within an AppProvider')
  }
  return context
}

export function useCart() {
  const {
    cartItems,
    cartCount,
    addToCart,
    updateCartQuantity,
    removeFromCart,
  } = useApp()
  return { cartItems, cartCount, addToCart, updateCartQuantity, removeFromCart }
}

export function useWishlist() {
  const { wishlistIds, isWishlisted, toggleWishlist, addToWishlist } = useApp()
  return { wishlistIds, isWishlisted, toggleWishlist, addToWishlist }
}

export function useAppState() {
  return useApp()
}