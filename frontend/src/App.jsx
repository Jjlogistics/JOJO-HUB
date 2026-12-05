import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import PublicLayout from './layouts/PublicLayout'
import AccountLayout from './layouts/AccountLayout'
import AdminLayout from './layouts/AdminLayout'
import CheckoutLayout from './layouts/CheckoutLayout'
import Home from './pages/Home'
import RequireAuth from './components/auth/RequireAuth'
import Notifications from './pages/Notifications'
import { NotificationProvider } from './context/NotificationContext'
import './App.css'
import './styles/components/admin.css'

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
const OrderConfirmation = lazyPage(() => import('./pages/OrderConfirmation'))
const Login = lazyPage(() => import('./pages/Login'))
const Signup = lazyPage(() => import('./pages/Signup'))
const VerifyEmail = lazyPage(() => import('./pages/VerifyEmail'))
const ForgotPassword = lazyPage(() => import('./pages/ForgotPassword'))
const NotFound = lazyPage(() => import('./pages/NotFound'))
const Account = lazyPage(() => import('./pages/Account'))
const Addresses = lazyPage(() => import('./pages/Addresses'))
const Categories = lazyPage(() => import('./pages/Categories'))
const CustomerPage = lazyPage(() => import('./pages/CustomerPage'))
const AccountEmptyPage = lazyPage(() => import('./pages/AccountEmptyPage'))
const AccountSettings = lazyPage(() => import('./pages/AccountSettings'))
const AdminCatalog = lazyPage(() => import('./pages/AdminCatalog'))
const AccountOrders = lazyPage(() => import('./pages/AccountOrders'))
const AccountOrderDetail = lazyPage(() => import('./pages/AccountOrderDetail'))
const AdminLogin = lazyPage(() => import('./pages/admin/Login'))
const AdminDashboard = lazyPage(() => import('./pages/admin/Dashboard'))
const AdminProducts = lazyPage(() => import('./pages/admin/Products'))
const AdminCategories = lazyPage(() => import('./pages/admin/Categories'))
const AdminInventory = lazyPage(() => import('./pages/admin/Inventory'))
const AdminCustomers = lazyPage(() => import('./pages/admin/Customers'))
const AdminOrders = lazyPage(() => import('./pages/admin/Orders'))
const AdminOrderDetail = lazyPage(() => import('./pages/admin/OrderDetail'))
const AdminPromotions = lazyPage(() => import('./pages/admin/Promotions'))
const AdminActivity = lazyPage(() => import('./pages/admin/Activity'))
const AdminSettings = lazyPage(() => import('./pages/admin/Settings'))
const AdminUsers = lazyPage(() => import('./pages/admin/Administrators'))
const AdminAnalytics = lazyPage(() => import('./pages/admin/Analytics'))
const AdminSupportTickets = lazyPage(() => import('./pages/admin/SupportTickets'))
const AdminSupportTicketDetail = lazyPage(() => import('./pages/admin/SupportTicketDetail'))
const AdminSuppliers = lazyPage(() => import('./pages/admin/Suppliers'))
const AdminSupplierDetail = lazyPage(() => import('./pages/admin/SupplierDetail'))
const AdminSupplierForm = lazyPage(() => import('./pages/admin/SupplierForm'))
const AdminSupplierVerification = lazyPage(() => import('./pages/admin/SupplierVerification'))
const AdminSupplierProductMapping = lazyPage(() => import('./pages/admin/SupplierProductMapping'))
const AdminAliExpressCallback = lazyPage(() => import('./pages/admin/AliExpressCallback'))
const AdminSupplierImport = lazyPage(() => import('./pages/SupplierImport'))
const AdminRefunds = lazyPage(() => import('./pages/admin/Refunds'))
const AdminDisputes = lazyPage(() => import('./pages/admin/Disputes'))
const AdminPaymentTransactions = lazyPage(() => import('./pages/admin/PaymentTransactions'))
const AdminReconciliationHistory = lazyPage(() => import('./pages/admin/ReconciliationHistory'))
const AdminInvestigations = lazyPage(() => import('./pages/admin/Investigations'))
const AccountSupport = lazyPage(() => import('./pages/Support'))
const AccountSupportTicket = lazyPage(() => import('./pages/SupportTicket'))
const RefundRequest = lazyPage(() => import('./pages/RefundRequest'))
const RefundHistory = lazyPage(() => import('./pages/RefundHistory'))
const RefundDetail = lazyPage(() => import('./pages/RefundDetail'))
const DisputeSubmission = lazyPage(() => import('./pages/DisputeSubmission'))
const DisputeHistory = lazyPage(() => import('./pages/DisputeHistory'))
const DisputeDetail = lazyPage(() => import('./pages/DisputeDetail'))
function App() {
  return (
    <NotificationProvider>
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
            path="/verify-email"
            element={<VerifyEmail />}
          />
          <Route
            path="/forgot-password"
            element={<ForgotPassword />}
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
          {/* Inside PublicLayout so an unknown customer URL still renders with
              the site header, main landmark and footer. */}
          <Route path="*" element={<NotFound />} />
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
            element={<AccountOrders />}
          />
          <Route
            path="orders/:orderId"
            element={<AccountOrderDetail />}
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
          <Route
            path="notifications"
            element={<Notifications />}
          />
          <Route
            path="support"
            element={<AccountSupport />}
          />
          <Route
            path="support/tickets/:ticketId"
            element={<AccountSupportTicket />}
          />
          <Route
            path="refunds"
            element={<RefundHistory />}
          />
          <Route
            path="refunds/request"
            element={<RefundRequest />}
          />
          <Route
            path="refunds/:id"
            element={<RefundDetail />}
          />
          <Route
            path="disputes"
            element={<DisputeHistory />}
          />
          <Route
            path="disputes/new"
            element={<DisputeSubmission />}
          />
          <Route
            path="disputes/:id"
            element={<DisputeDetail />}
          />
        </Route>

        <Route path="/checkout" element={<CheckoutLayout />}>
          <Route index element={<Checkout />} />
          <Route path="confirmation" element={<OrderConfirmation />} />
        </Route>

        <Route path="/admin/login" element={<AdminLogin />} />
        <Route element={<AdminLayout />}>
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/products" element={<AdminProducts />} />
          <Route path="/admin/categories" element={<AdminCategories />} />
          <Route path="/admin/inventory" element={<AdminInventory />} />
          <Route path="/admin/customers" element={<AdminCustomers />} />
          <Route path="/admin/orders" element={<AdminOrders />} />
          <Route path="/admin/orders/:orderId" element={<AdminOrderDetail />} />
          <Route path="/admin/promotions" element={<AdminPromotions />} />
          <Route path="/admin/activity" element={<AdminActivity />} />
          <Route path="/admin/settings" element={<AdminSettings />} />
          <Route path="/admin/administrators" element={<AdminUsers />} />
          <Route path="/admin/analytics" element={<AdminAnalytics />} />
          <Route path="/admin/support/tickets" element={<AdminSupportTickets />} />
          <Route path="/admin/support/tickets/:ticketId" element={<AdminSupportTicketDetail />} />
          <Route path="/admin/refunds" element={<AdminRefunds />} />
          <Route path="/admin/disputes" element={<AdminDisputes />} />
          <Route path="/admin/payment-transactions" element={<AdminPaymentTransactions />} />
          <Route path="/admin/reconciliation-history" element={<AdminReconciliationHistory />} />
          <Route path="/admin/investigations" element={<AdminInvestigations />} />
          <Route path="/admin/suppliers" element={<AdminSuppliers />} />
          <Route path="/admin/suppliers/new" element={<AdminSupplierForm />} />
          <Route path="/admin/suppliers/:supplierId" element={<AdminSupplierDetail />} />
          <Route path="/admin/suppliers/:supplierId/verification" element={<AdminSupplierVerification />} />
          <Route path="/admin/suppliers/:supplierId/products" element={<AdminSupplierProductMapping />} />
          <Route path="/admin/aliexpress/import" element={<AdminSupplierImport />} />
          <Route path="/admin/aliexpress/callback" element={<AdminAliExpressCallback />} />
        </Route>
      </Routes>
    </NotificationProvider>
  )
}

export default App