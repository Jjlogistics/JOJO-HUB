import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminCategoryController } from '../controllers/adminCategoryController.js'
import { CategoryRepository } from '../repositories/categoryRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'

export function createAdminCategoriesRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
  categoryRepository,
  activityLogService,
} = {}) {
  const router = Router()
  const repository = categoryRepository || new CategoryRepository(db)
  const logs = activityLogService
  const controller = createAdminCategoryController({ categoryRepository: repository, activityLogService: logs })

  router.use(authenticate)
  router.get('/', requirePermission('categories:read'), controller.list)
  router.get('/:id', requirePermission('categories:read'), controller.get)
  router.post('/', requirePermission('categories:write'), controller.create)
  router.patch('/:id', requirePermission('categories:write'), controller.update)
  router.delete('/:id', requirePermission('categories:write'), controller.delete)
  return router
}
