import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Heart, LogOut, ShieldCheck, UserRound, ShoppingCart } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { getAuthErrorMessage } from '../../utils/authErrors'

export default function HeaderActions({ cartCount = 0, wishlistCount = 0, className = '' }) {
  const { isAuthenticated, catalogAdmin, signOut } = useAuth()
  const navigate = useNavigate()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [signoutError, setSignoutError] = useState('')

  async function handleSignOut() {
    // Guard against duplicate submissions while the
    // Firebase sign-out request is in progress.
    if (isSigningOut) return
    setIsSigningOut(true)
    setSignoutError('')

    try {
      await signOut()
      navigate('/', { replace: true })
    } catch (error) {
      // Keep the customer signed in and show the
      // failure instead of swallowing it silently.
      setSignoutError(getAuthErrorMessage(error))
    } finally {
      setIsSigningOut(false)
    }
  }

  return (
    <div className={`header-actions ${className}`} aria-label="Account and cart actions">
      <Link
        to="/wishlist"
        className="icon-button wishlist-button"
        aria-label={`Wishlist${wishlistCount ? `, ${wishlistCount} items` : ''}`}
      >
        <Heart size={20} className="icon" aria-hidden="true" />
        {wishlistCount > 0 && (
          <span className="badge-count" aria-label={`${wishlistCount} items in wishlist`}>
            {wishlistCount > 99 ? '99+' : wishlistCount}
          </span>
        )}
      </Link>

      <Link
        to={isAuthenticated ? '/account' : '/login'}
        className="icon-button account-button"
        aria-label={isAuthenticated ? 'Your account' : 'Your account — sign in'}
      >
        <UserRound size={20} className="icon" aria-hidden="true" />
      </Link>

      {catalogAdmin && (
        <Link
          to="/admin/catalog"
          className="icon-button admin-button"
          aria-label="Admin"
        >
          <ShieldCheck size={20} className="icon" aria-hidden="true" />
        </Link>
      )}

      {isAuthenticated && (
        <span className="signout-wrapper">
          <button
            type="button"
            className="icon-button signout-button"
            onClick={handleSignOut}
            disabled={isSigningOut}
            aria-busy={isSigningOut}
            aria-label={isSigningOut ? 'Signing out…' : 'Sign out'}
          >
            <LogOut size={20} className="icon" aria-hidden="true" />
          </button>
          {signoutError && (
            <p className="signout-error" role="alert">
              {signoutError}
            </p>
          )}
        </span>
      )}

      <Link to="/cart" className="cart-button" aria-label={`Shopping cart${cartCount ? `, ${cartCount} items` : ''}`}>
        <ShoppingCart size={20} className="icon" aria-hidden="true" />
        <span className="cart-label">Cart</span>
        <span className={`badge-count ${cartCount === 0 ? 'empty' : ''}`} aria-label={`${cartCount} items in cart`}>
          {cartCount > 99 ? '99+' : cartCount}
        </span>
      </Link>
    </div>
  )
}
