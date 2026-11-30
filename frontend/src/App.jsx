import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import PublicLayout from './layouts/PublicLayout'
import AccountLayout from './layouts/AccountLayout'
import CheckoutLayout from './layouts/CheckoutLayout'
import Home from './pages/Home'
import RequireAuth from './components/auth/RequireAuth'
import './App.css'

// Route-level pages are lazy-loaded so the initial bundle only
// pays for the homepage and the shared app shell. The layouts,
// the auth gate, and the homepage itself stay eager so the
// header, navigation, and authentication state are available
// immediately and navigation never breaks during page loads.
function PageFallback() {
  return (
    <div className="page-fallback" role="status">
      <span className="auth-spinner" aria-hidden="true" />
      <span>Loading…</span>
    </div>
  )
}

function lazyPage(importPage) {
  const Page = lazy(importPage)

  return function LazyPage(props) {
    return (
      <Suspense fallback={<PageFallback />}>
        <Page {...props} />
      </Suspense>
    )
  }
}

const Shop = lazyPage(() => import('./pages/Shop'))
const ProductDetails = lazyPage(() => import('./pages/ProductDetails'))
const Cart = lazyPage(() => import('./pages/Cart'))
const Wishlist = lazyPage(() => import('./pages/Wishlist'))
const Checkout = lazyPage(() => import('./pages/Checkout'))
const Login = lazyPage(() => import('./pages/Login'))
const Signup = lazyPage(() => import('./pages/Signup'))
const ForgotPassword = lazyPage(() => import('./pages/ForgotPassword'))
const VerifyEmail = lazyPage(() => import('./pages/VerifyEmail'))
const NotFound = lazyPage(() => import('./pages/NotFound'))
const Account = lazyPage(() => import('./pages/Account'))
const Addresses = lazyPage(() => import('./pages/Addresses'))
const Categories = lazyPage(() => import('./pages/Categories'))
const CustomerPage = lazyPage(() => import('./pages/CustomerPage'))
const AccountEmptyPage = lazyPage(() => import('./pages/AccountEmptyPage'))
const AccountSettings = lazyPage(() => import('./pages/AccountSettings'))
const AdminCatalog = lazyPage(() => import('./pages/AdminCatalog'))
const AdminProducts = lazyPage(() => import('./pages/AdminProducts'))
const AdminAliExpress = lazyPage(() => import('./pages/AdminAliExpress'))
const AdminAliExpressCallback = lazyPage(() => import('./pages/AdminAliExpressCallback'))
function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route
          index
          element={<Home />}
        />
        <Route
          path="/shop"
          element={<Shop />}
        />
        <Route path="/admin/catalog" element={<AdminCatalog />} />
        <Route path="/admin/products" element={<AdminProducts />} />
        <Route path="/admin/aliexpress" element={<AdminAliExpress />} />
        <Route path="/admin/aliexpress/callback" element={<AdminAliExpressCallback />} />
        <Route
          path="/categories"
          element={<Categories />}
        />
        <Route
          path="/product/:slug"
          element={<ProductDetails />}
        />
        <Route
          path="/cart"
          element={<Cart />}
        />
        <Route
          path="/login"
          element={<Login />}
        />
        <Route
          path="/signup"
          element={<Signup />}
        />
        <Route
          path="/forgot-password"
          element={<ForgotPassword />}
        />
        <Route
          path="/verify-email"
          element={<VerifyEmail />}
        />
        <Route
          path="/wishlist"
          element={<Wishlist />}
        />
        <Route
          path="/special-delivery"
          element={<CustomerPage page="special-delivery" />}
        />
        <Route
          path="/about"
          element={<CustomerPage page="about" />}
        />
        <Route
          path="/how-it-works"
          element={<CustomerPage page="how-it-works" />}
        />
        <Route
          path="/contact"
          element={<CustomerPage page="contact" />}
        />
        <Route
          path="/terms"
          element={<CustomerPage page="terms" />}
        />
      </Route>

      <Route
        path="/account"
        element={
          <RequireAuth>
            <AccountLayout />
          </RequireAuth>
        }
      >
        <Route
          index
          element={<Account />}
        />
        <Route
          path="orders"
          element={<AccountEmptyPage page="orders" />}
        />
        <Route
          path="addresses"
          element={<Addresses />}
        />
        <Route
          path="reviews"
          element={<AccountEmptyPage page="reviews" />}
        />
        <Route
          path="settings"
          element={<AccountSettings />}
        />
      </Route>

      <Route path="/checkout" element={<CheckoutLayout />}>
        <Route index element={<Checkout />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

export default App
