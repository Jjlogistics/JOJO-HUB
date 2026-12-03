import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, Heart, LogOut, UserRound, ShoppingCart } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { getAuthErrorMessage } from '../../utils/authErrors'
import { useNotification } from '../../context/useNotification'
import { useTranslation } from 'react-i18next'
import LanguageSwitcher from '../common/LanguageSwitcher'
import CurrencySwitcher from '../common/CurrencySwitcher'

export default function HeaderActions({ cartCount = 0, wishlistCount = 0, className = '' }) {
  const { isAuthenticated, loading: authLoading, signOut } = useAuth()
  const navigate = useNavigate()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [signoutError, setSignoutError] = useState('')
  const { unreadCount } = useNotification()
  const { t } = useTranslation()
  const showNotifications = isAuthenticated && !authLoading

  async function handleSignOut() {
    // Guard against duplicate submissions while the
    // Keep the action disabled while the server session is being cleared.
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
    <div className={`header-actions ${className}`} aria-label={t('header.accountAndCartActions')}>
      <LanguageSwitcher />
      <CurrencySwitcher />
      <Link
        to="/wishlist"
        className="icon-button wishlist-button"
        aria-label={wishlistCount
          ? `${t('header.wishlist')}, ${wishlistCount} ${t('header.wishlistItems')}`
          : t('header.wishlist')}
      >
        <Heart size={20} className="icon" aria-hidden="true" />
        {wishlistCount > 0 && (
          <span className="badge-count" aria-label={`${wishlistCount} ${t('header.wishlistItems')}`}>
            {wishlistCount > 99 ? '99+' : wishlistCount}
          </span>
        )}
      </Link>

      {showNotifications && (
        <Link
          to="/account/notifications"
          className="icon-button notifications-button"
          aria-label={unreadCount
            ? `${t('header.notifications')}, ${unreadCount} ${t('header.notificationsUnread')}`
            : t('header.notifications')}
        >
          <Bell size={20} className="icon" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="badge-count" aria-label={`${unreadCount} ${t('header.notificationsUnread')}`}>
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </Link>
      )}

      <Link
        to={isAuthenticated ? '/account' : '/login'}
        className="icon-button account-button"
        aria-label={isAuthenticated ? t('header.yourAccountDashboard') : t('header.signInToYourAccount')}
      >
        <UserRound size={20} className="icon" aria-hidden="true" />
      </Link>

      {isAuthenticated && (
        <span className="signout-wrapper">
          <button
            type="button"
            className="icon-button signout-button"
            onClick={handleSignOut}
            disabled={isSigningOut}
            aria-busy={isSigningOut}
            aria-label={isSigningOut ? t('header.signingOut') : t('header.signOut')}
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

      <Link to="/cart" className="cart-button" aria-label={cartCount
        ? `${t('header.shoppingCart')}, ${cartCount} ${t('header.cartItems')}`
        : t('header.shoppingCart')}
      >
        <ShoppingCart size={20} className="icon" aria-hidden="true" />
        <span className="cart-label">{t('header.cartLabel')}</span>
        <span className={`badge-count ${cartCount === 0 ? 'empty' : ''}`} aria-label={`${cartCount} ${t('header.cartItems')}`}>
          {cartCount > 99 ? '99+' : cartCount}
        </span>
      </Link>
    </div>
  )
}