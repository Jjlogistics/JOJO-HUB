import { ActivityLogRepository } from '../repositories/activityLogRepository.js'

const MAX_LIMIT = 50

export class ActivityLogService {
  constructor(db) {
    this.logs = new ActivityLogRepository(db)
  }

  async log({ adminId, adminEmail, action, resourceType, resourceId, details, ipAddress, userAgent }) {
    return this.logs.log({
      adminId,
      adminEmail,
      action,
      resourceType,
      resourceId: resourceId || null,
      details: details || null,
      ipAddress: ipAddress || null,
      userAgent: userAgent || null,
    })
  }

  async list({ page = 1, limit = 50, adminId, action, resourceType, resourceId } = {}) {
    const filter = {}
    if (adminId) filter.adminId = adminId
    if (action) filter.action = action
    if (resourceType) filter.resourceType = resourceType
    if (resourceId) filter.resourceId = resourceId

    const skip = (page - 1) * limit
    // Cap the page size so the service cannot be driven to an unbounded scan
    // even if a caller forgets to bound the query.
    const cappedLimit = Math.min(limit, MAX_LIMIT)
    const items = await this.logs.findAll(filter, { skip, limit: cappedLimit })
    const total = await this.logs.collection.countDocuments(filter)
    const totalPages = Math.max(1, Math.ceil(total / cappedLimit))
    return {
      items: items.map((log) => ({ ...log, id: String(log._id) })),
      pagination: { page, limit: cappedLimit, total, totalPages },
    }
  }
}
