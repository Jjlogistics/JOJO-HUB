import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminOrderController } from '../controllers/adminOrderController.js'
import { OrderRepository } from '../repositories/orderRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'

export function createAdminOrdersRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
  orderRepository,
  activityLogService,
  userRepository,
  paymentRepository,
  refundRepository,
  disputeRepository,
  supplierProductRepository,
} = {}) {
  const router = Router()
  const repository = orderRepository || new OrderRepository(db)
  const logs = activityLogService
  const controller = createAdminOrderController({
    orderRepository: repository,
    activityLogService: logs,
    userRepository,
    paymentRepository,
    refundRepository,
    disputeRepository,
    supplierProductRepository,
  })

  router.use(authenticate)
  // Static collection routes must be declared before the parameterised `/:orderId`
  // route so they are not captured as an id.
  router.get('/stats', requirePermission('orders:read'), controller.stats)
  router.get('/', requirePermission('orders:read'), controller.list)
  router.get('/:orderId', requirePermission('orders:read'), controller.get)
  router.get('/:orderId/transitions', requirePermission('orders:read'), controller.allowedTransitions)
  router.patch('/:orderId', requirePermission('orders:write'), controller.update)
  return router
}