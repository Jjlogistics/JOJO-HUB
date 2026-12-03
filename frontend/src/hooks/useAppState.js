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
    cart,
    cartLoading,
    cartError,
    cartNotice,
    clearCartNotice,
    isServerCart,
    refreshCart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
  } = useApp()
  return {
    cartItems,
    cartCount,
    cart,
    cartLoading,
    cartError,
    cartNotice,
    clearCartNotice,
    isServerCart,
    refreshCart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
  }
}

export function useWishlist() {
  const { wishlistIds, wishlistCount, displayableWishlistIds, isWishlisted, toggleWishlist, addToWishlist } = useApp()
  return { wishlistIds, wishlistCount, displayableWishlistIds, isWishlisted, toggleWishlist, addToWishlist }
}

export function useAppState() {
  return useApp()
}