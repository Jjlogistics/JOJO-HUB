import { getDatabase } from '../config/db.js'
import { AdminSettingsService } from '../services/adminSettingsService.js'

function apiError(res, status, code, message, extra = {}) {
  return res.status(status).json({ error: { code, message, ...extra } })
}

// Categories whose modification requires elevated (sensitive) permissions.
// Platform availability and the maintenance toggle can change storefront
// availability, so they are gated behind settings:write:sensitive.
const SENSITIVE_CATEGORIES = new Set(['platform'])

function hasSensitiveChanges(patch) {
  if (!patch || typeof patch !== 'object') return false
  if (patch.safeguards !== undefined) return true
  for (const category of SENSITIVE_CATEGORIES) {
    if (patch[category] !== undefined) return true
  }
  // Maintenance mode is a sensitive availability control.
  if (patch.general && typeof patch.general === 'object' && patch.general.maintenanceMode !== undefined) {
    return true
  }
  return false
}

export function createAdminSettingsController({
  activityLogService,
  db,
  settingsService,
} = {}) {
  const service = settingsService || new AdminSettingsService(db || getDatabase(), { activityLogService })

  return {
    async get(req, res) {
      try {
        const data = await service.get()
        return res.json({ data: { ...data, id: 'global' } })
      } catch {
        return apiError(res, 500, 'SETTINGS_GET_FAILED', 'Settings could not be retrieved.')
      }
    },

    async update(req, res) {
      // Sensitive changes require elevated permissions. The route already
      // requires settings:write; this adds the elevated check for sensitive
      // categories so an ordinary writer cannot change availability controls.
      if (hasSensitiveChanges(req.body) && req.admin?.role !== 'SUPER_ADMIN') {
        return apiError(
          res,
          403,
          'INSUFFICIENT_PERMISSIONS',
          'This change requires elevated administrator permissions.',
        )
      }
      try {
        const data = await service.update(req.body || {}, {
          adminId: req.admin?.id || 'system',
          adminEmail: req.admin?.email || 'system',
          description: req.body?.changeDescription,
          ipAddress: req.ip || null,
          userAgent: req.get?.('User-Agent') || null,
        })
        return res.json({ data: { ...data, id: 'global' } })
      } catch (error) {
        if (error?.code === 'SETTINGS_VALIDATION_ERROR') {
          return apiError(res, 400, 'SETTINGS_VALIDATION_ERROR', 'Settings could not be updated.', {
            details: error.errors,
          })
        }
        return apiError(res, 500, 'SETTINGS_UPDATE_FAILED', 'Settings could not be updated.')
      }
    },

    async history(req, res) {
      try {
        const page = /^[1-9]\d*$/.test(String(req.query?.page || '1')) ? Number(req.query.page) : 1
        const rawLimit = /^[1-9]\d*$/.test(String(req.query?.limit || '50')) ? Number(req.query.limit) : 50
        const result = await service.listHistory({
          page,
          limit: Math.min(rawLimit, 100),
          category: req.query?.category,
          adminId: req.query?.adminId,
        })
        return res.json({ data: result.items, pagination: result.pagination })
      } catch {
        return apiError(res, 500, 'SETTINGS_HISTORY_FAILED', 'Settings history could not be retrieved.')
      }
    },
  }
}