import { ActivityLogService } from '../services/activityLogService.js'

const MAX_LIMIT = 50

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

export function createAdminActivityController({
  activityLogService,
} = {}) {
  const logs = activityLogService

  return {
    async list(req, res) {
      try {
        const page = /^[1-9]\d*$/.test(String(req.query.page || '1')) ? Number(req.query.page || '1') : 1
        const rawLimit = /^[1-9]\d*$/.test(String(req.query.limit || '50')) ? Number(req.query.limit || '50') : 50
        const limit = Math.min(rawLimit, MAX_LIMIT)
        const filter = {}
        if (req.query.adminId) filter.adminId = req.query.adminId
        if (req.query.action) filter.action = req.query.action
        if (req.query.resourceType) filter.resourceType = req.query.resourceType
        const skip = (page - 1) * limit
        const items = await logs.list({ page, limit, ...filter })
        return res.json({
          data: items.items,
          pagination: items.pagination,
        })
      } catch {
        return apiError(res, 500, 'ACTIVITY_LIST_FAILED', 'Activity logs could not be retrieved.')
      }
    },
  }
}
