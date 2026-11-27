import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminTransactionReconciliationController } from '../controllers/adminTransactionReconciliationController.js'
import { PaymentRepository } from '../repositories/paymentRepository.js'
import { OrderRepository } from '../repositories/orderRepository.js'
import { UserRepository } from '../repositories/userRepository.js'
import { PaymentReconciliationRepository } from '../repositories/paymentReconciliationRepository.js'
import { TransactionReconciliationService } from '../services/transactionReconciliationService.js'

// Administrative payment transaction monitoring and reconciliation.
//
// These endpoints are read-mostly: they surface existing payment records and
// record reconciliation *decisions* in a separate append-only collection. They
// never move money, trigger refunds, mutate orders, or contact payment
// providers. Mutating decisions require the `payments:write` permission; all
// reads require `payments:read`.
export function createAdminTransactionReconciliationRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
  paymentRepository,
  orderRepository,
  userRepository,
  paymentReconciliationRepository,
  transactionReconciliationService,
  activityLogService,
} = {}) {
  const router = Router()
  const payments = paymentRepository || new PaymentRepository(db)
  const orders = orderRepository || new OrderRepository(db)
  const users = userRepository || new UserRepository(db)
  const reconciliations = paymentReconciliationRepository || new PaymentReconciliationRepository(db)
  const service = transactionReconciliationService || new TransactionReconciliationService({
    paymentRepository: payments,
    orderRepository: orders,
    userRepository: users,
    paymentReconciliationRepository: reconciliations,
    activityLogService,
  })
  const controller = createAdminTransactionReconciliationController({ transactionReconciliationService: service })

  router.use(authenticate)

  // Static collection routes must be declared before the parameterised `/:id`
  // route so they are not captured as an id.
  router.get('/stats', requirePermission('payments:read'), controller.stats)
  router.get('/history', requirePermission('payments:read'), controller.history)
  router.get('/investigations', requirePermission('payments:read'), controller.investigations)
  router.get('/', requirePermission('payments:read'), controller.list)
  router.get('/:id', requirePermission('payments:read'), controller.get)
  router.post('/:id/decision', requirePermission('payments:write'), controller.decision)

  return router
}