import { useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import SEO from '../components/seo/SEO'
import Breadcrumbs from '../components/seo/Breadcrumbs'
import CartHeader from '../components/cart/CartHeader'
import CartItem from '../components/cart/CartItem'
import CartSummary from '../components/cart/CartSummary'
import CartEmptyState from '../components/cart/CartEmptyState'
import { useCart, useWishlist } from '../hooks/useAppState'
import { calculateCartSubtotals } from '../utils/cartPricing'
import { getPageMetadata } from '../config/site'

export default function Cart() {
  const { cartItems, cartCount, updateCartQuantity, removeFromCart } = useCart()
  const { isWishlisted, addToWishlist } = useWishlist()
  const metadata = getPageMetadata('cart')

  const subtotals = useMemo(
    () => calculateCartSubtotals(cartItems),
    [cartItems],
  )

  const breadcrumbItems = [
    { label: 'Home', path: '/' },
    { label: 'Cart', path: '/cart' },
  ]

  const handleQuantityChange = useCallback(
    (key, quantity) => {
      updateCartQuantity(key, quantity)
    },
    [updateCartQuantity],
  )

  const handleRemove = useCallback(
    (key) => {
      removeFromCart(key)
    },
    [removeFromCart],
  )

  const handleSaveToWishlist = useCallback(
    (productId) => {
      addToWishlist(productId)
    },
    [addToWishlist],
  )

  return (
    <main className="cart-page">
      <SEO
        title={metadata.title}
        description={metadata.description}
        canonical={metadata.canonical}
        robots={metadata.robots}
      />
      <div className="container">
        <nav className="cart-breadcrumbs" aria-label="Breadcrumb">
          <Breadcrumbs items={breadcrumbItems} />
        </nav>

        <CartHeader cartCount={cartCount} />

        {cartItems.length === 0 ? (
          <CartEmptyState />
        ) : (
          <>
            <div className="cart-layout">
              <section
                className="cart-items-section"
                aria-labelledby="cart-items-heading"
              >
                <h2 id="cart-items-heading" className="sr-only">
                  Cart items
                </h2>
                <ul className="cart-items" role="list">
                  {cartItems.map((item) => (
                    <li key={item.key} className="cart-items-item">
                      <CartItem
                        item={item}
                        wishlisted={isWishlisted(item.productId)}
                        onQuantityChange={handleQuantityChange}
                        onRemove={handleRemove}
                        onSaveToWishlist={handleSaveToWishlist}
                      />
                    </li>
                  ))}
                </ul>
              </section>
              <CartSummary subtotals={subtotals} cartItems={cartItems} />
            </div>
            <div className="cart-footer">
              <Link to="/shop" className="cart-continue-shopping">
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Continue Shopping</span>
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
