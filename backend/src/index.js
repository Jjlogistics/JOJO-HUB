import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cors from 'cors'
import helmet from 'helmet'
import { loadEnv } from './config/env.js'
import {
  connectDatabase,
  closeDatabase,
  getDatabase,
  isDatabaseConnected,
  getMongoConnectionErrorDetails,
} from './config/db.js'
import cookieParser from 'cookie-parser'
import { AuthService } from './services/authService.js'
import { EmailService } from './services/emailService.js'
import { createCsrfMiddleware, issueCsrfToken } from './middleware/csrf.js'
import healthRoutes from './routes/healthRoutes.js'
import { createAuthRoutes } from './routes/authRoutes.js'
import { createCatalogRoutes } from './routes/catalogRoutes.js'
import { createAdminCatalogRoutes } from './routes/adminCatalogRoutes.js'
import { createAdminAuthRoutes } from './routes/adminAuthRoutes.js'
import { createAdminUsersRoutes } from './routes/adminUsersRoutes.js'
import { createAdminCategoriesRoutes } from './routes/adminCategoriesRoutes.js'
import { createAdminCustomersRoutes } from './routes/adminCustomersRoutes.js'
import { createAdminOrdersRoutes } from './routes/adminOrdersRoutes.js'
import { createAdminPromotionsRoutes } from './routes/adminPromotionsRoutes.js'
import { createAdminSettingsRoutes } from './routes/adminSettingsRoutes.js'
import { createAdminActivityRoutes } from './routes/adminActivityRoutes.js'
import { createAdminAnalyticsRoutes } from './routes/adminAnalyticsRoutes.js'
import { createAdminInventoryRoutes } from './routes/adminInventoryRoutes.js'
import { createOrderExpiryService } from './services/orderExpiryService.js'
import { createPaymentReconciliationService } from './services/paymentReconciliationService.js'
import { createAdminOrderExpiryRoutes } from './routes/adminOrderExpiryRoutes.js'
import { createAdminPaymentReconciliationRoutes } from './routes/adminPaymentReconciliationRoutes.js'
import { createAdminTransactionReconciliationRoutes } from './routes/adminTransactionReconciliationRoutes.js'
import { createCustomerProfileRoutes } from './routes/customerProfileRoutes.js'
import { createAddressRoutes } from './routes/addressRoutes.js'
import { createCustomerOrderRoutes } from './routes/customerOrderRoutes.js'
import { createCartRoutes } from './routes/cartRoutes.js'
import { createTicketRoutes } from './routes/ticketRoutes.js'
import { createAdminTicketRoutes } from './routes/adminTicketRoutes.js'
import { createAdminSupplierRoutes } from './routes/adminSupplierRoutes.js'
import { createAdminAliExpressRoutes } from './routes/adminAliExpressRoutes.js'
import { createAdminRefundRoutes } from './routes/adminRefundRoutes.js'
import { createAdminDisputeRoutes } from './routes/adminDisputeRoutes.js'
import { createCustomerRefundRoutes } from './routes/customerRefundRoutes.js'
import { createCustomerDisputeRoutes } from './routes/customerDisputeRoutes.js'
import { createUserRoutes } from '../routes/userRoutes.js'
import rateLimit from 'express-rate-limit'
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js'
import { createAdminAuthMiddleware } from './middleware/rbacMiddleware.js'
import { createAuthMiddleware } from './middleware/authMiddleware.js'

const env = loadEnv()
const corsOrigins = env.CORS_ORIGIN
  .split(',')
  .map((origin) => new URL(origin.trim()).origin)

const app = express()
app.set('trust proxy', 1)

// Simple in-memory store for the auth rate limiter that supports full reset
// between test runs, ensuring test isolation without disabling rate limiting.
class TestRateLimitStore {
  constructor() {
    this.hits = new Map()
    this.resetTimes = new Map()
  }
  async init() { return undefined }
  async increment(key) {
    const now = Date.now()
    const windowMs = 15 * 60 * 1000
    const resetTime = this.resetTimes.get(key)
    if (!resetTime || now > resetTime) {
      this.hits.set(key, 1)
      this.resetTimes.set(key, now + windowMs)
      return { totalHits: 1 }
    }
    const hits = (this.hits.get(key) || 0) + 1
    this.hits.set(key, hits)
    return { totalHits: hits }
  }
  async decrement(key) {
    const hits = this.hits.get(key)
    if (hits !== undefined) {
      this.hits.set(key, Math.max(0, hits - 1))
    }
  }
  async resetKey(key) {
    this.hits.delete(key)
    this.resetTimes.delete(key)
  }
  async resetAll() {
    this.hits.clear()
    this.resetTimes.clear()
  }
}

// Track every rate-limit store so the full set can be reset between test runs
// for isolation. Rate limiting remains enabled; only per-test hit counts clear.
const rateLimitStores = []
function createRateLimitStore() {
  const store = new TestRateLimitStore()
  rateLimitStores.push(store)
  return store
}

const authRateLimitStore = createRateLimitStore()
const refreshRateLimitStore = createRateLimitStore()
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  store: authRateLimitStore,
})
// Automatic session refreshes are legitimate and more frequent than interactive
// logins, so this limiter is deliberately more lenient while still bounding abuse.
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  store: refreshRateLimitStore,
})
// Admin routes are permission-gated; rate limiting is defense-in-depth against
// enumeration and brute-force on protected admin endpoints. Each admin area gets
// its own limiter so a high-volume read endpoint (analytics) cannot exhaust the
// budget of a sensitive write endpoint (settings, orders).
const adminAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  store: createRateLimitStore(),
})
const adminOrdersLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  store: createRateLimitStore(),
})
const adminInventoryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  store: createRateLimitStore(),
})
const adminSettingsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  store: createRateLimitStore(),
})
const adminCatalogLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  store: createRateLimitStore(),
})
const adminUsersLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  store: createRateLimitStore(),
})
const adminCategoriesLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  store: createRateLimitStore(),
})
const adminCustomersLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  store: createRateLimitStore(),
})
const adminPromotionsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  store: createRateLimitStore(),
})
const adminActivityLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  store: createRateLimitStore(),
})
const adminAnalyticsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  store: createRateLimitStore(),
})
const adminSupportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  store: createRateLimitStore(),
})
const adminSuppliersLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  store: createRateLimitStore(),
})
const adminAliExpressLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  store: createRateLimitStore(),
})
const adminOrderExpiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  store: createRateLimitStore(),
})
const adminPaymentReconciliationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  store: createRateLimitStore(),
})
const adminPaymentTransactionsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  store: createRateLimitStore(),
})
const adminRefundLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  store: createRateLimitStore(),
})
const adminDisputeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  store: createRateLimitStore(),
})

// Admin order-expiry and payment-reconciliation mutating endpoints require
// administrator authentication in addition to the per-route rate limiter.
const adminAuth = createAdminAuthMiddleware(env.JWT_SECRET)

app.use(helmet())
app.use(cors({
  origin: corsOrigins,
  credentials: true,
}))
app.use(cookieParser())
app.use(express.json({ limit: '1mb' }))

app.use('/api', healthRoutes)
app.use(createCsrfMiddleware(corsOrigins.join(',')))
app.get('/api/csrf-token', issueCsrfToken)

export { app, env }

function removeMountedHandler(handler) {
  const stack = app._router?.stack
  if (!Array.isArray(stack)) return
  const index = stack.findIndex((layer) => layer.handle === handler)
  if (index >= 0) stack.splice(index, 1)
}

function dbRequiredMiddleware(req, res, next) {
  if (!isDatabaseConnected()) {
    return res.status(503).json({
      error: { code: 'DATABASE_UNAVAILABLE', message: 'The service database is unavailable.' },
    })
  }
  next()
}

export async function start(port, { emailService: suppliedEmailService } = {}) {
  if (app._hasErrorHandlers) {
    removeMountedHandler(notFoundHandler)
    removeMountedHandler(errorHandler)
    app._hasErrorHandlers = false
  }
  if (typeof app._catalogRouter !== 'undefined') {
    removeMountedHandler(app._catalogRouter)
    app._catalogRouter = undefined
  }
  if (typeof app._adminCatalogRouter !== 'undefined') {
    removeMountedHandler(app._adminCatalogRouter)
    app._adminCatalogRouter = undefined
  }
  if (typeof app._customerProfileRouter !== 'undefined') {
    removeMountedHandler(app._customerProfileRouter)
    app._customerProfileRouter = undefined
  }
  if (typeof app._addressRouter !== 'undefined') {
    removeMountedHandler(app._addressRouter)
    app._addressRouter = undefined
  }
  if (typeof app._customerOrderRouter !== 'undefined') {
    removeMountedHandler(app._customerOrderRouter)
    app._customerOrderRouter = undefined
  }
  if (typeof app._cartRouter !== 'undefined') {
    removeMountedHandler(app._cartRouter)
    app._cartRouter = undefined
  }
  if (typeof app._authRouter !== 'undefined') {
    removeMountedHandler(app._authRouter)
    app._authRouter = undefined
  }
  if (typeof app._versionedUserRouter !== 'undefined') {
    removeMountedHandler(app._versionedUserRouter)
    app._versionedUserRouter = undefined
  }
  if (typeof app._adminAuthRouter !== 'undefined') {
    removeMountedHandler(app._adminAuthRouter)
    app._adminAuthRouter = undefined
  }
  if (typeof app._adminUsersRouter !== 'undefined') {
    removeMountedHandler(app._adminUsersRouter)
    app._adminUsersRouter = undefined
  }
  if (typeof app._adminCategoriesRouter !== 'undefined') {
    removeMountedHandler(app._adminCategoriesRouter)
    app._adminCategoriesRouter = undefined
  }
  if (typeof app._adminCustomersRouter !== 'undefined') {
    removeMountedHandler(app._adminCustomersRouter)
    app._adminCustomersRouter = undefined
  }
  if (typeof app._adminOrdersRouter !== 'undefined') {
    removeMountedHandler(app._adminOrdersRouter)
    app._adminOrdersRouter = undefined
  }
  if (typeof app._adminPromotionsRouter !== 'undefined') {
    removeMountedHandler(app._adminPromotionsRouter)
    app._adminPromotionsRouter = undefined
  }
  if (typeof app._adminSettingsRouter !== 'undefined') {
    removeMountedHandler(app._adminSettingsRouter)
    app._adminSettingsRouter = undefined
  }
  if (typeof app._adminActivityRouter !== 'undefined') {
    removeMountedHandler(app._adminActivityRouter)
    app._adminActivityRouter = undefined
  }
  if (typeof app._adminOrderExpiryRouter !== 'undefined') {
    removeMountedHandler(app._adminOrderExpiryRouter)
    app._adminOrderExpiryRouter = undefined
  }
  if (typeof app._adminPaymentReconciliationRouter !== 'undefined') {
    removeMountedHandler(app._adminPaymentReconciliationRouter)
    app._adminPaymentReconciliationRouter = undefined
  }
  if (typeof app._adminInventoryRouter !== 'undefined') {
    removeMountedHandler(app._adminInventoryRouter)
    app._adminInventoryRouter = undefined
  }
  if (typeof app._adminAnalyticsRouter !== 'undefined') {
    removeMountedHandler(app._adminAnalyticsRouter)
    app._adminAnalyticsRouter = undefined
  }
  if (typeof app._ticketRouter !== 'undefined') {
    removeMountedHandler(app._ticketRouter)
    app._ticketRouter = undefined
  }
  if (typeof app._adminTicketRouter !== 'undefined') {
    removeMountedHandler(app._adminTicketRouter)
    app._adminTicketRouter = undefined
  }
  if (typeof app._adminSuppliersRouter !== 'undefined') {
    removeMountedHandler(app._adminSuppliersRouter)
    app._adminSuppliersRouter = undefined
  }
  if (typeof app._adminAliExpressRouter !== 'undefined') {
    removeMountedHandler(app._adminAliExpressRouter)
    app._adminAliExpressRouter = undefined
  }
  if (typeof app._customerRefundRouter !== 'undefined') {
    removeMountedHandler(app._customerRefundRouter)
    app._customerRefundRouter = undefined
  }
  if (typeof app._customerDisputeRouter !== 'undefined') {
    removeMountedHandler(app._customerDisputeRouter)
    app._customerDisputeRouter = undefined
  }
  if (typeof app._adminRefundRouter !== 'undefined') {
    removeMountedHandler(app._adminRefundRouter)
    app._adminRefundRouter = undefined
  }
  if (typeof app._adminDisputeRouter !== 'undefined') {
    removeMountedHandler(app._adminDisputeRouter)
    app._adminDisputeRouter = undefined
  }
  if (typeof app._adminTransactionReconciliationRouter !== 'undefined') {
    removeMountedHandler(app._adminTransactionReconciliationRouter)
    app._adminTransactionReconciliationRouter = undefined
  }
  try {
    await connectDatabase(env)
    // Fully reset the rate limiter stores between test runs for isolation.
    // Rate limiting remains enabled; only the per-test hit counts are cleared.
    await Promise.all(rateLimitStores.map((store) => store.resetAll()))
    const db = getDatabase()
    const authService = new AuthService(db, env.JWT_SECRET, env.JWT_REFRESH_SECRET, {
      disableEmailVerification: env.DISABLE_EMAIL_VERIFICATION,
    })
    const emailService = suppliedEmailService || new EmailService(env)
    const authOptions = { emailService, disableEmailVerification: env.DISABLE_EMAIL_VERIFICATION }
    const authRouter = createAuthRoutes(authService, env.JWT_SECRET, authLimiter, refreshLimiter, authOptions)
    const versionedUserRouter = createUserRoutes(authService, env.JWT_SECRET, authLimiter, refreshLimiter, authOptions)
    app._authRouter = authRouter
    app._versionedUserRouter = versionedUserRouter
    app.use('/api/auth', dbRequiredMiddleware, authRouter)
    app.use('/api/v1/users', dbRequiredMiddleware, versionedUserRouter)
    const customerAuth = createAuthMiddleware(env.JWT_SECRET)
    const catalogRouter = createCatalogRoutes(db, { authenticate: customerAuth })
    const adminCatalogRouter = createAdminCatalogRoutes(db, { authenticate: adminAuth })
    const customerProfileRouter = createCustomerProfileRoutes(db, { authenticate: customerAuth })
    const addressRouter = createAddressRoutes(db, { authenticate: customerAuth })
    const customerOrderRouter = createCustomerOrderRoutes(db, { authenticate: customerAuth })
    const cartRouter = createCartRoutes(db, { authenticate: customerAuth })
    const activityLogService = new (await import('./services/activityLogService.js')).ActivityLogService(db)
    const adminAuthRouter = createAdminAuthRoutes(db, {
      jwtSecret: env.JWT_SECRET,
      jwtRefreshSecret: env.JWT_REFRESH_SECRET,
      activityLogService,
    })
    const adminUsersRouter = createAdminUsersRoutes(db, { activityLogService })
    const adminCategoriesRouter = createAdminCategoriesRoutes(db, { activityLogService })
    const adminCustomersRouter = createAdminCustomersRoutes(db, { activityLogService })
    const adminOrdersRouter = createAdminOrdersRoutes(db, {
      activityLogService,
      userRepository: new (await import('./repositories/userRepository.js')).UserRepository(db),
      paymentRepository: new (await import('./repositories/paymentRepository.js')).PaymentRepository(db),
      refundRepository: new (await import('./repositories/refundRepository.js')).RefundRepository(db),
      disputeRepository: new (await import('./repositories/disputeRepository.js')).DisputeRepository(db),
      supplierProductRepository: new (await import('./repositories/supplierProductRepository.js')).SupplierProductRepository(db),
    })
    const adminPromotionsRouter = createAdminPromotionsRoutes(db, { activityLogService })
    const adminSettingsRouter = createAdminSettingsRoutes(db, { activityLogService })
    const adminActivityRouter = createAdminActivityRoutes(db, { activityLogService })
    const adminInventoryRouter = createAdminInventoryRoutes(db, { activityLogService })
    const orderExpiryService = createOrderExpiryService({ orderRepository: new (await import('./repositories/orderRepository.js')).OrderRepository(db) })
    const adminOrderExpiryRouter = createAdminOrderExpiryRoutes(orderExpiryService, { adminAuth, rateLimiter: adminOrderExpiryLimiter })
    const paymentReconciliationService = createPaymentReconciliationService({ orderRepository: new (await import('./repositories/orderRepository.js')).OrderRepository(db) })
    const adminPaymentReconciliationRouter = createAdminPaymentReconciliationRoutes(paymentReconciliationService, { adminAuth, rateLimiter: adminPaymentReconciliationLimiter })
    const adminAnalyticsRouter = createAdminAnalyticsRoutes(db, { activityLogService })
    const ticketRouter = createTicketRoutes(db, { authenticate: customerAuth })
    const adminTicketRouter = createAdminTicketRoutes(db, { activityLogService })
    const adminSuppliersRouter = createAdminSupplierRoutes(db, {
      activityLogService,
      supplierProductRepository: new (await import('./repositories/supplierProductRepository.js')).SupplierProductRepository(db),
    })
    const adminAliExpressRouter = createAdminAliExpressRoutes(db, {
      activityLogService,
      supplierProductRepository: new (await import('./repositories/supplierProductRepository.js')).SupplierProductRepository(db),
      productRepository: new (await import('./repositories/productRepository.js')).ProductRepository(db),
      env,
    })
    const customerRefundRouter = createCustomerRefundRoutes(db, { authenticate: customerAuth })
    const customerDisputeRouter = createCustomerDisputeRoutes(db, { authenticate: customerAuth })
    const adminRefundRouter = createAdminRefundRoutes(db, { activityLogService })
    const adminDisputeRouter = createAdminDisputeRoutes(db)
    const adminTransactionReconciliationRouter = createAdminTransactionReconciliationRoutes(db, { activityLogService })
    app._catalogRouter = catalogRouter
    app._adminCatalogRouter = adminCatalogRouter
    app._customerProfileRouter = customerProfileRouter
    app._addressRouter = addressRouter
    app._customerOrderRouter = customerOrderRouter
    app._cartRouter = cartRouter
    app._adminAuthRouter = adminAuthRouter
    app._adminUsersRouter = adminUsersRouter
    app._adminCategoriesRouter = adminCategoriesRouter
    app._adminCustomersRouter = adminCustomersRouter
    app._adminOrdersRouter = adminOrdersRouter
    app._adminPromotionsRouter = adminPromotionsRouter
    app._adminSettingsRouter = adminSettingsRouter
    app._adminActivityRouter = adminActivityRouter
    app._adminOrderExpiryRouter = adminOrderExpiryRouter
    app._adminPaymentReconciliationRouter = adminPaymentReconciliationRouter
    app._adminInventoryRouter = adminInventoryRouter
    app._adminAnalyticsRouter = adminAnalyticsRouter
    app._ticketRouter = ticketRouter
    app._adminTicketRouter = adminTicketRouter
    app._adminSuppliersRouter = adminSuppliersRouter
    app._adminAliExpressRouter = adminAliExpressRouter
    app._customerRefundRouter = customerRefundRouter
    app._customerDisputeRouter = customerDisputeRouter
    app._adminRefundRouter = adminRefundRouter
    app._adminDisputeRouter = adminDisputeRouter
    app._adminTransactionReconciliationRouter = adminTransactionReconciliationRouter
    app.use('/api/catalog', dbRequiredMiddleware, catalogRouter)
    app.use('/api/admin/catalog', adminCatalogLimiter, dbRequiredMiddleware, adminCatalogRouter)
    app.use('/api/customer', dbRequiredMiddleware, customerProfileRouter)
    app.use('/api/customer/addresses', dbRequiredMiddleware, addressRouter)
    app.use('/api/customer', dbRequiredMiddleware, customerOrderRouter)
    app.use('/api/customer', dbRequiredMiddleware, ticketRouter)
    app.use('/api/cart', dbRequiredMiddleware, cartRouter)
    app.use('/api/admin/auth', adminAuthLimiter, dbRequiredMiddleware, adminAuthRouter)
    app.use('/api/admin/users', adminUsersLimiter, dbRequiredMiddleware, adminUsersRouter)
    app.use('/api/admin/categories', adminCategoriesLimiter, dbRequiredMiddleware, adminCategoriesRouter)
    app.use('/api/admin/customers', adminCustomersLimiter, dbRequiredMiddleware, adminCustomersRouter)
    app.use('/api/admin/orders', adminOrdersLimiter, dbRequiredMiddleware, adminOrdersRouter)
    app.use('/api/admin/promotions', adminPromotionsLimiter, dbRequiredMiddleware, adminPromotionsRouter)
    app.use('/api/admin/settings', adminSettingsLimiter, dbRequiredMiddleware, adminSettingsRouter)
    app.use('/api/admin/activity', adminActivityLimiter, dbRequiredMiddleware, adminActivityRouter)
    app.use('/api/admin/inventory', adminInventoryLimiter, dbRequiredMiddleware, adminInventoryRouter)
    app.use('/api/admin/order-expiry', adminOrderExpiryLimiter, dbRequiredMiddleware, adminOrderExpiryRouter)
    app.use('/api/admin/payment-reconciliation', adminPaymentReconciliationLimiter, dbRequiredMiddleware, adminPaymentReconciliationRouter)
    app.use('/api/admin/analytics', adminAnalyticsLimiter, dbRequiredMiddleware, adminAnalyticsRouter)
    app.use('/api/admin/support', adminSupportLimiter, dbRequiredMiddleware, adminTicketRouter)
    app.use('/api/admin/suppliers', adminSuppliersLimiter, dbRequiredMiddleware, adminSuppliersRouter)
    app.use('/api/admin/aliexpress', adminAliExpressLimiter, dbRequiredMiddleware, adminAliExpressRouter)
    app.use('/api/customer/refunds', dbRequiredMiddleware, customerRefundRouter)
    app.use('/api/customer/disputes', dbRequiredMiddleware, customerDisputeRouter)
    app.use('/api/admin/refunds', adminRefundLimiter, dbRequiredMiddleware, adminRefundRouter)
    app.use('/api/admin/disputes', adminDisputeLimiter, dbRequiredMiddleware, adminDisputeRouter)
    app.use('/api/admin/payment-transactions', adminPaymentTransactionsLimiter, dbRequiredMiddleware, adminTransactionReconciliationRouter)
  } catch (error) {
    console.error('Database connection failed', getMongoConnectionErrorDetails(error))
    // In test mode the suite intentionally exercises the degraded path (routes
    // stay mounted behind dbRequiredMiddleware and /api/health reports 503), so
    // startup continues. Outside tests a required database that cannot be
    // reached is a fatal startup error: rethrow so the process exits non-zero
    // and the host (e.g. Render) reports a failed deploy instead of a service
    // that looks live but can never pass its readiness health check.
    if (env.NODE_ENV !== 'test') {
      throw error
    }
  }
  if (!app._hasErrorHandlers) {
    app.use(notFoundHandler)
    app.use(errorHandler)
    app._hasErrorHandlers = true
  }
  const listenPort = (port !== undefined && port !== null) ? port : env.PORT
  const server = app.listen(listenPort, () => {
    console.log(`JOJO HUB backend listening on port ${listenPort}`)
  })
  // Bound how long a single connection can stay open. These protect a
  // persistent host from slow/idle connections without altering API
  // behaviour for well-behaved clients. keepAliveTimeout must stay below the
  // host's idle timeout (e.g. load balancer) to avoid reusing closed sockets.
  server.keepAliveTimeout = env.NODE_ENV === 'test' ? 1_000 : 61_000
  server.headersTimeout = 65_000
  server.requestTimeout = 120_000
  process.removeAllListeners('SIGINT')
  process.removeAllListeners('SIGTERM')
  let shuttingDown = false
  const shutdown = async () => {
    if (shuttingDown) return
    shuttingDown = true
    try { server.close() } catch {}
    try { await closeDatabase() } catch {}
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  await new Promise((resolve) => server.on('listening', resolve))
  return server
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] || '')) {
  start().catch((error) => {
    console.error('Failed to start backend', {
      name: error?.name || 'Error',
      code: error?.code || 'STARTUP_FAILED',
    })
    process.exit(1)
  })
}
